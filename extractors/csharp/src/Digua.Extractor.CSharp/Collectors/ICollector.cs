using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>從讀進來的 Compilation 收集快照的一部分，寫進 builder。</summary>
public interface ICollector
{
    void Collect(CompiledRepository repository, SnapshotBuilder builder);
}
