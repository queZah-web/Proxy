#!/bin/sh
# Build ldbtool: writes/reads a Bedrock world database with Mojang's own
# LevelDB fork (zlib-compressed tables), taken from the amulet-leveldb sdist.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=${WORK:-$HERE/.ldb}
mkdir -p "$WORK" && cd "$WORK"
[ -d amulet_leveldb-1.0.7 ] || {
  curl -sSLO https://files.pythonhosted.org/packages/35/63/c80ec73ea8d6f1143c2493f4fbb0b0baec37279fa85a34944c7e7b191935/amulet_leveldb-1.0.7.tar.gz
  tar xzf amulet_leveldb-1.0.7.tar.gz
}
cd amulet_leveldb-1.0.7/leveldb-mcpe
S="db/builder.cc db/c.cc db/db_impl.cc db/db_iter.cc db/dbformat.cc db/filename.cc db/log_reader.cc db/log_writer.cc db/memtable.cc db/repair.cc db/table_cache.cc db/version_edit.cc db/version_set.cc db/write_batch.cc table/block.cc table/block_builder.cc table/filter_block.cc table/format.cc table/iterator.cc table/merger.cc table/table.cc table/table_builder.cc table/two_level_iterator.cc util/arena.cc util/bloom.cc util/cache.cc util/coding.cc util/comparator.cc util/crc32c.cc util/env.cc util/filter_policy.cc util/hash.cc util/histogram.cc util/logging.cc util/options.cc util/status.cc db/zlib_compressor.cc port/port_posix_sse.cc port/port_posix.cc util/env_posix.cc"
g++ -O2 -std=c++17 -DLEVELDB_PLATFORM_POSIX -DDLLX= -I. -Iinclude $S "$HERE/ldbtool.cc" -lz -lpthread -o "$HERE/ldbtool"
echo "built $HERE/ldbtool"
