"""Write and read a Bedrock world database through ldbtool (Mojang LevelDB)."""
import struct
import subprocess
from pathlib import Path

TOOL = Path(__file__).resolve().parent / "ldbtool"


class Writer:
    def __init__(self, db_dir):
        Path(db_dir).mkdir(parents=True, exist_ok=True)
        self.p = subprocess.Popen([str(TOOL), "write", str(db_dir)], stdin=subprocess.PIPE)
        self.count = 0

    def put(self, key, value):
        self.p.stdin.write(struct.pack("<I", len(key)) + key + struct.pack("<I", len(value)) + value)
        self.count += 1

    def close(self):
        self.p.stdin.close()
        if self.p.wait() != 0:
            raise RuntimeError("ldbtool write failed")


def read_all(db_dir):
    out = subprocess.run([str(TOOL), "dump", str(db_dir)], capture_output=True, check=True).stdout
    p, recs = 0, {}
    while p < len(out):
        (n,) = struct.unpack_from("<I", out, p); p += 4
        k = out[p:p + n]; p += n
        (n,) = struct.unpack_from("<I", out, p); p += 4
        recs[k] = out[p:p + n]; p += n
    return recs
