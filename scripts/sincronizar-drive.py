"""Copy changed Drive files and resolve the current season."""
import hashlib
import json
import os
import re
from pathlib import Path
import tempfile
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen

API = 'https://www.googleapis.com/drive/v3/files'
ROOT = '13NW4Fg7XoOV9oxKmqeQxitoZz3QLfN7W'
DIRECTORY = 'application/vnd.google-apps.folder'
SEASONS = {'invierno': 'Invierno', 'verano': 'Verano'}
WEEKS = {'primera-semana': 'Primera semana', 'segunda-semana': 'Segunda semana'}
DAYS = dict(zip('lunes martes miercoles jueves viernes sabado domingo'.split(),
                'Lunes Martes Miércoles Jueves Viernes Sábado Domingo'.split()))
MEALS = {'comida': 'Comida', 'cena': 'Cena'}
BASE = Path(__file__).resolve().parents[1]
LIMIT = 30 * 1024 * 1024


class Drive:
    def __init__(self, api_key, root_keys=None):
        self.api_key = api_key
        self.resource_keys = root_keys or {}

    def request(self, path='', **params):
        headers = {}
        if self.resource_keys:
            headers['X-Goog-Drive-Resource-Keys'] = ','.join(
                f'{file_id}/{key}' for file_id, key in self.resource_keys.items())
        params['key'] = self.api_key
        return urlopen(Request(API + path + '?' + urlencode(params),
                               headers=headers), timeout=45)

    def children(self, ids):
        ids = list(ids)
        results = {parent: {} for parent in ids}
        for offset in range(0, len(ids), 20):
            search = ' or '.join(f"'{parent}' in parents" for parent in ids[offset:offset+20])
            params = dict(q=f'trashed = false and ({search})', pageSize=1000,
                          supportsAllDrives='true', includeItemsFromAllDrives='true',
                          fields='nextPageToken,incompleteSearch,files(id,name,mimeType,parents,size,md5Checksum,resourceKey)')
            while True:
                with self.request(**params) as response:
                    data = json.load(response)
                if data.get('incompleteSearch'):
                    raise RuntimeError('Drive devolvió una lista incompleta')
                for file in data.get('files', []):
                    if file.get('resourceKey'):
                        self.resource_keys[file['id']] = file['resourceKey']
                    for parent in file.get('parents', []):
                        if parent in results:
                            results[parent].setdefault(file['name'], []).append(file)
                if not data.get('nextPageToken'):
                    break
                params['pageToken'] = data['nextPageToken']
        return results

    def download(self, source, target):
        digest = hashlib.md5(usedforsecurity=False)
        size = 0
        with self.request('/' + source['id'], alt='media', supportsAllDrives='true') as response:
            with target.open('wb') as output:
                while chunk := response.read(1024 * 1024):
                    size += len(chunk)
                    if size > int(source['size']):
                        raise RuntimeError('El tamaño cambió durante la descarga')
                    output.write(chunk)
                    digest.update(chunk)
        if size != int(source['size']) or digest.hexdigest() != source['md5Checksum']:
            raise RuntimeError('El archivo cambió durante la descarga')


def one(items, name, mime=None):
    files = items.get(name, [])
    if len(files) != 1 or (mime and files[0]['mimeType'] != mime):
        return None
    return files[0]


def marker(items):
    counts = tuple(len(items.get(name, [])) for name in ('menú activo.docx', 'menú no activo.docx'))
    return {(1, 0): True, (0, 1): False}.get(counts)


def descend(drive, parents, names):
    children = drive.children(parents.values())
    result = {}
    for key, parent in parents.items():
        for slug, name in names.items():
            found = one(children[parent], name, DIRECTORY)
            if found:
                result[(*key, slug)] = found['id']
    return result, children


def usable(source):
    return source and source.get('md5Checksum') and 0 < int(source.get('size', 0)) <= LIMIT


def identical(path, source):
    if not path.is_file() or path.stat().st_size != int(source['size']):
        return False
    with path.open('rb') as file:
        return hashlib.file_digest(file, lambda: hashlib.md5(usedforsecurity=False)).hexdigest() == source['md5Checksum']


def parse_root(value):
    if not value:
        return ROOT, {}
    url = urlsplit(value.strip())
    if url.scheme != 'https' or url.hostname != 'drive.google.com':
        raise ValueError('DRIVE_FOLDER_URL debe ser un enlace de carpeta de Google Drive')
    match = re.fullmatch(r'/(?:drive/(?:u/\d+/)?folders)/([A-Za-z0-9_-]+)/?', url.path)
    if not match:
        raise ValueError('El enlace debe contener /drive/folders/ seguido del ID de carpeta')
    folder_id = match.group(1)
    key = parse_qs(url.query).get('resourcekey', [''])[0]
    if key and not re.fullmatch(r'[A-Za-z0-9_-]+', key):
        raise ValueError('La clave de recurso no es válida')
    return folder_id, {folder_id: key} if key else {}


def synchronize(drive, base, root_id=ROOT):
    config_path = base / 'config.json'
    config = json.loads(config_path.read_text(encoding='utf-8'))
    seasons, _ = descend(drive, {(): root_id}, SEASONS)
    if len(seasons) != len(SEASONS):
        raise RuntimeError('Faltan las carpetas Invierno o Verano, o están duplicadas')
    weeks, season_contents = descend(drive, seasons, WEEKS)
    status = {season: marker(season_contents[folder_id]) for (season,), folder_id in seasons.items()}
    active = [season for season, enabled in status.items() if enabled is True]
    requested = active[0] if len(active) == 1 and None not in status.values() else None
    days, _ = descend(drive, weeks, DAYS)
    meals, _ = descend(drive, days, MEALS)
    contents = drive.children(meals.values())
    complete = {season: 0 for season in SEASONS}
    with tempfile.TemporaryDirectory(dir=base) as temporary:
        pending = []
        for key, folder_id in meals.items():
            paths = [base / 'presentaciones' / Path(*key) / f'presentacion.{ext}'
                     for ext in ('pptx', 'mp4')]
            sources = [one(contents[folder_id], path.name) for path in paths]
            if not all(map(usable, sources)):
                print('Se conserva la versión publicada de ' + '/'.join(key))
                continue
            complete[key[0]] += 1
            for path, source in zip(paths, sources):
                if not identical(path, source):
                    staging = Path(temporary) / str(len(pending))
                    drive.download(source, staging)
                    pending.append((staging, path))
        for staging, path in pending:
            path.parent.mkdir(parents=True, exist_ok=True)
            staging.replace(path)

    if requested and complete[requested] == len(WEEKS) * len(DAYS) * len(MEALS):
        if config['menuActivo'] != requested:
            config['menuActivo'] = requested
            config_path.write_text(json.dumps(config, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    else:
        print('Se conserva el menú activo: marcadores ambiguos o fichas incompletas')
    print(f'{len(pending)} archivos actualizados. Menú: {config["menuActivo"]}')


if __name__ == '__main__':
    folder, keys = parse_root(os.getenv('DRIVE_FOLDER_URL'))
    api_key = os.environ.get('DRIVE_API_KEY')
    if not api_key:
        raise RuntimeError('Falta la clave de la API de Drive')
    synchronize(Drive(api_key, keys), BASE, folder)
