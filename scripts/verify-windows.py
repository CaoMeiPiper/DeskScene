"""Verify our solid LZMA NSIS build contains the same files as the portable archive."""
import lzma
import sys
import zipfile
import zlib
from pathlib import Path


def verify_installer(installer, portable, arch=None):
    if arch is None:
        arch = 'arm64' if '-arm64-' in str(portable) else 'x64'
    machine = {'arm64': b'\x64\xaa', 'x64': b'\x64\x86'}[arch]
    binary = Path(installer).read_bytes()
    marker = binary.index(bytes.fromhex('efbeadde') + b'NullsoftInst') - 4
    assert binary[:2] == b'MZ'
    assert int.from_bytes(binary[-4:], 'little') == zlib.crc32(binary[512:-4]), 'CRC mismatch'
    # The 28-byte NSIS firstheader is followed by the LZMA properties and raw stream.
    offset = marker + 28
    assert binary[offset] == 0x5D
    size = int.from_bytes(binary[offset+1:offset+5], 'little')
    assert 4096 <= size <= 128 * 1024 * 1024
    decoder = lzma.LZMADecompressor(format=lzma.FORMAT_RAW,
        filters=[{'id': lzma.FILTER_LZMA1, 'dict_size': size}])
    contents = decoder.decompress(binary[offset+5:-4], max_length=128*1024*1024)
    assert decoder.eof
    with zipfile.ZipFile(portable) as archive:
        assert archive.testzip() is None
        files = {p for p in archive.namelist() if not p.endswith('/')}
        assert files == {'DeskScene/' + n for n in ['WebView2-LICENSE.txt', 'WebView2Loader.dll', 'THIRD_PARTY_NOTICES.txt','ReadMe.txt','LICENSE.txt','DeskScene.exe']}
        for name in files:
            file = archive.read(name)
            assert file and file in contents, name
            if name.endswith(('.dll','.exe')):
                header = int.from_bytes(file[60:64],'little')
                assert file[header:header+6] == b'PE\0\0' + machine, f'Expected Windows {arch}'
            if name.endswith('.exe'):
                assert b'WebView2Loader.dll' in file
                for marker in ['ms-settings:startupapps', r'CurrentVersion\Run', '--login']:
                    assert marker.encode('utf-16le') in file, 'Missing release login path'
                assert 'DeskScene.LoginTest.'.encode('utf-16le') not in file, 'Smoke target'
                assert not any(dll in file for dll in [b'libunwind.dll',b'libwinpthread-1.dll',b'libgcc_s_seh-1.dll'])
                assert str(Path.home()).encode() not in file, 'Home directory in binary'
            print(f'OK  {name}  {len(file)} bytes')
    print('NSIS CRC and all archive files verified.')


if __name__ == '__main__':
    verify_installer(*sys.argv[1:])
