"""Publica una imagen por diapositiva y conserva los vídeos que se editaron después."""
import hashlib
import json
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import tempfile

ROOT = Path.cwd()
PATH = re.compile(r'presentaciones/(?:[a-z0-9_-]+/)+presentacion\.(pptx|mp4)')


def last_change(*paths):
    return subprocess.check_output(
        ['git', 'log', '-1', '--format=%H', '--', *map(str, paths)], text=True
    ).strip()


def build(site):
    config = json.loads((ROOT / 'config.json').read_text(encoding='utf-8'))
    takes = [entry for menu in config['menus'].values() for entry in menu.values()]
    slides = {}
    kept = []
    with tempfile.TemporaryDirectory() as working:
        work = Path(working)
        jobs = []
        for i, entry in enumerate(takes):
            deck, video = Path(entry['pptx']), Path(entry['mp4'])
            if not all(PATH.fullmatch(str(path)) for path in (deck, video)):
                raise ValueError(f'Ruta de ficha no válida: {entry}')
            if deck.suffix != '.pptx' or video.suffix != '.mp4' or deck.parent != video.parent:
                raise ValueError(f'La toma no comparte carpeta: {entry}')
            if not deck.is_file():
                raise FileNotFoundError(deck)
            staged = work / f'ficha-{i:02}.pptx'
            shutil.copyfile(deck, staged)
            jobs.append((staged, deck, video))

        subprocess.run(
            ['libreoffice', f'-env:UserInstallation={(work / "perfil").as_uri()}',
             '--headless', '--convert-to', 'pdf:impress_pdf_Export', '--outdir', str(work),
             *[str(staged) for staged, _, _ in jobs]], check=True, timeout=600
        )
        for staged, deck, video in jobs:
            pdf = staged.with_suffix('.pdf')
            prefix = work / staged.stem
            subprocess.run(['pdftoppm', '-scale-to', '1920', '-png', str(pdf), str(prefix)],
                           check=True, timeout=120)
            pages = sorted(work.glob(prefix.name + '-*.png'), key=lambda p: int(p.stem.rsplit('-', 1)[1]))
            if not pages:
                raise RuntimeError(f'El PowerPoint no produjo diapositivas: {deck}')
            directory = site / deck.parent / 'diapositivas'
            directory.mkdir(parents=True, exist_ok=True)
            urls = []
            for n, image in enumerate(pages, 1):
                output = directory / f'{n:02}.webp'
                subprocess.run(['cwebp', '-quiet', '-q', '87', '-sharp_yuv', str(image), '-o', str(output)],
                               check=True, timeout=60)
                image.unlink()
                digest = hashlib.sha256(output.read_bytes()).hexdigest()[:20]
                urls.append(f'{output.relative_to(site).as_posix()}?v={digest}')
            newest = last_change(deck, video)
            if video.is_file() and newest and newest != last_change(deck):
                kept.append(video)
                print(f'{deck.parent}: {len(urls)} imágenes; se mantiene el MP4 actualizado después', flush=True)
            else:
                slides[video.as_posix()] = urls

    if kept:
        prepare = runpy.run_path(str(ROOT / 'scripts/preparar-videos.py'))['prepare']
        for path in kept:
            prepare(path, site / path)
    (site / 'diapositivas.json').write_text(json.dumps({'tomas': slides}, indent=2) + '\n', encoding='utf-8')
    print(f'{len(takes)} PPTX convertidos; {len(slides)} tomas en WebP; {len(kept)} vídeos conservados.', flush=True)


if __name__ == '__main__':
    build(Path(sys.argv[1]))
