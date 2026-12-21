"""Little-endian NBT, as Bedrock stores it in level.dat and the world database.

Python values map to tags like this: dict -> Compound, str -> String,
float -> Float, int -> Int, bool -> Byte. Wrap a value to pick another type:
Byte(1), Short(3), Long(5), List(tag, [...]) for lists (a bare list is a list
of the type of its first element).
"""
import struct

END, BYTE, SHORT, INT, LONG, FLOAT, DOUBLE, BYTE_ARRAY, STRING, LIST, COMPOUND = range(11)


class Byte(int): pass
class Short(int): pass
class Long(int): pass


class List(list):
    def __init__(self, tag, items=()):
        super().__init__(items)
        self.tag = tag


def tag_of(v):
    if isinstance(v, bool) or isinstance(v, Byte): return BYTE
    if isinstance(v, Short): return SHORT
    if isinstance(v, Long): return LONG
    if isinstance(v, int): return INT
    if isinstance(v, float): return FLOAT
    if isinstance(v, str): return STRING
    if isinstance(v, list): return LIST
    if isinstance(v, dict): return COMPOUND
    raise TypeError(f"no NBT tag for {type(v)}")


def _str(s):
    b = s.encode("utf-8")
    return struct.pack("<H", len(b)) + b


def payload(v, t=None):
    t = tag_of(v) if t is None else t
    if t == BYTE: return struct.pack("<b", int(v))
    if t == SHORT: return struct.pack("<h", v)
    if t == INT: return struct.pack("<i", v)
    if t == LONG: return struct.pack("<q", v)
    if t == FLOAT: return struct.pack("<f", v)
    if t == STRING: return _str(v)
    if t == LIST:
        et = v.tag if isinstance(v, List) else (tag_of(v[0]) if v else END)
        return struct.pack("<bi", et, len(v)) + b"".join(payload(x, et) for x in v)
    if t == COMPOUND:
        return b"".join(struct.pack("<b", tag_of(x)) + _str(k) + payload(x) for k, x in v.items()) + b"\x00"
    raise TypeError(t)


def root(v, name=""):
    """A named root compound, as stored on disk."""
    return struct.pack("<b", COMPOUND) + _str(name) + payload(v)


# ---------------------------------------------------------------- reading
class Reader:
    def __init__(self, data, pos=0):
        self.d, self.p = data, pos

    def take(self, n):
        b = self.d[self.p:self.p + n]
        self.p += n
        return b

    def s(self):
        (n,) = struct.unpack("<H", self.take(2))
        return self.take(n).decode("utf-8")

    def val(self, t):
        if t == BYTE: return struct.unpack("<b", self.take(1))[0]
        if t == SHORT: return struct.unpack("<h", self.take(2))[0]
        if t == INT: return struct.unpack("<i", self.take(4))[0]
        if t == LONG: return struct.unpack("<q", self.take(8))[0]
        if t == FLOAT: return struct.unpack("<f", self.take(4))[0]
        if t == DOUBLE: return struct.unpack("<d", self.take(8))[0]
        if t == STRING: return self.s()
        if t == BYTE_ARRAY:
            (n,) = struct.unpack("<i", self.take(4))
            return self.take(n)
        if t == LIST:
            et, n = struct.unpack("<bi", self.take(5))
            return [self.val(et) for _ in range(n)]
        if t == COMPOUND:
            out = {}
            while True:
                (ct,) = struct.unpack("<b", self.take(1))
                if ct == END: return out
                k = self.s()
                out[k] = self.val(ct)
        if t == 11:
            (n,) = struct.unpack("<i", self.take(4))
            return list(struct.unpack(f"<{n}i", self.take(4 * n)))
        raise ValueError(f"bad tag {t}")

    def root(self):
        (t,) = struct.unpack("<b", self.take(1))
        self.s()
        return self.val(t)
