using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>收集 EF Core 設定的資料庫種類。</summary>
public sealed class DatabaseKindCollector : ICollector
{
    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        builder.AddDatabaseKinds(DatabaseProviders.Collect(repository.Compilations));
    }
}
