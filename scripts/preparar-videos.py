"""Prepare the TV copies while leaving the source files in Git untouched."""
import json
import shutil
import struct
import subprocess
from pathlib import Path
import sys
import tempfile

TARGET = 20_000_000


def probe(path):
    command = ['ffprobe', '-v', 'error', '-show_entries',
               'stream=codec_type,codec_name,pix_fmt:format=duration', '-of', 'json', str(path)]
    return json.loads(subprocess.check_output(command))


def faststart(path):
    """Check that the metadata precedes the first media data box."""
    with path.open('rb') as video:
        end = path.stat().st_size
        metadata = False
        while video.tell() + 8 <= end:
            offset = video.tell()
            size, kind = struct.unpack('>I4s', video.read(8))
            header = 8
            if size == 1:
                long_size = video.read(8)
                if len(long_size) != 8:
                    return False
                size, = struct.unpack('>Q', long_size)
                header = 16
            elif size == 0:
                size = end - offset
            if size < header or offset + size > end:
                return False
            if kind == b'moov':
                metadata = True
            if kind == b'mdat':
                return metadata
            video.seek(offset + size)
    return False


def prepare(source, destination):
    before = source.stat().st_size
    streams = probe(source)['streams']
    video = next((stream for stream in streams if stream['codec_type'] == 'video'), {})
    audio = next((stream for stream in streams if stream['codec_type'] == 'audio'), {})
    if not video:
        raise ValueError(f'El archivo no contiene vídeo: {source}')
    compatible = video['codec_name'] == 'h264' and video.get('pix_fmt') == 'yuv420p'
    audio_compatible = not audio or audio['codec_name'] == 'aac'
    ready = compatible and audio_compatible and faststart(source)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if before < TARGET and ready:
        shutil.copyfile(source, destination)
        return
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        result = Path(tmp) / 'video.mp4'
        common = ['ffmpeg', '-nostdin', '-v', 'error', '-i', str(source),
                  '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-map_chapters', '-1']
        audio_args = ['-c:a', 'copy'] if audio_compatible else ['-c:a', 'aac', '-b:a', '96k']
        if before >= TARGET or not compatible:
            output = ['-vf', "scale=w='min(iw,1920)':h='min(ih,1080)':force_original_aspect_ratio=decrease:force_divisible_by=2",
                      '-c:v', 'libx264', '-preset', 'fast', '-crf', '22', '-pix_fmt', 'yuv420p',
                      '-threads', '2', '-filter_threads', '2']
            if audio:
                output += ['-c:a', 'aac', '-b:a', '96k']
            subprocess.run([*common, *output, '-movflags', '+faststart', str(result)], check=True)
            if compatible:
                remux = Path(tmp) / 'sin-recodificar.mp4'
                if ready:
                    remux = source
                else:
                    subprocess.run([*common, '-c:v', 'copy', *audio_args,
                                    '-movflags', '+faststart', str(remux)], check=True)
                if remux.stat().st_size <= result.stat().st_size:
                    shutil.copyfile(remux, result)
        else:
            subprocess.run([*common, '-c:v', 'copy', *audio_args,
                            '-movflags', '+faststart', str(result)], check=True)
        if not faststart(result):
            raise RuntimeError(f'La copia no tiene faststart: {source}')
        result.replace(destination)
    after = destination.stat().st_size
    print(f'{source}: {before/1e6:.1f} MB → {after/1e6:.1f} MB', flush=True)
    if after >= TARGET:
        print(f'::notice::La copia conserva el ajuste de calidad y ocupa {after/1e6:.1f} MB.', flush=True)


if __name__ == '__main__':
    source = Path('presentaciones')
    site = Path(sys.argv[1])
    for path in sorted(source.rglob('*.mp4')):
        if path.is_file():
            prepare(path, site / path)
