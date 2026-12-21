#include <cstdio>
#include <cstdint>
#include <string>
#include <vector>
#include "leveldb/db.h"
#include "leveldb/write_batch.h"
#include "leveldb/filter_policy.h"
#include "leveldb/cache.h"
#include "leveldb/zlib_compressor.h"
#include "leveldb/env.h"
using namespace leveldb;
class NullLogger : public Logger { public: void Logv(const char*, va_list) override {} };
static Options opts(bool create) {
  Options o; o.create_if_missing = create;
  o.filter_policy = NewBloomFilterPolicy(10);
  o.block_cache = NewLRUCache(40 * 1024 * 1024);
  o.write_buffer_size = 4 * 1024 * 1024;
  o.info_log = new NullLogger();
  o.compressors[0] = new ZlibCompressorRaw(-1);
  o.compressors[1] = new ZlibCompressor(-1);
  o.block_size = 163840;
  return o;
}
static bool rd(FILE* f, std::string& s) {
  uint32_t n; if (fread(&n, 4, 1, f) != 1) return false;
  s.resize(n); return n == 0 || fread(&s[0], 1, n, f) == n;
}
static void wr(FILE* f, const Slice& s) { uint32_t n = s.size(); fwrite(&n, 4, 1, f); fwrite(s.data(), 1, n, f); }
int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: ldbtool write|dump DIR\n"); return 2; }
  std::string mode = argv[1];
  DB* db; Status st = DB::Open(opts(mode == "write"), argv[2], &db);
  if (!st.ok()) { fprintf(stderr, "open: %s\n", st.ToString().c_str()); return 1; }
  if (mode == "write") {
    std::string k, v; WriteBatch b; size_t n = 0, total = 0;
    while (rd(stdin, k) && rd(stdin, v)) {
      b.Put(k, v); n++; total++;
      if (n >= 2000) { st = db->Write(WriteOptions(), &b); if (!st.ok()) { fprintf(stderr, "%s\n", st.ToString().c_str()); return 1; } b.Clear(); n = 0; }
    }
    if (n) db->Write(WriteOptions(), &b);
    db->CompactRange(nullptr, nullptr);
    fprintf(stderr, "wrote %zu keys\n", total);
  } else {
    Iterator* it = db->NewIterator(ReadOptions());
    for (it->SeekToFirst(); it->Valid(); it->Next()) { wr(stdout, it->key()); wr(stdout, it->value()); }
    delete it;
  }
  delete db;
  return 0;
}
