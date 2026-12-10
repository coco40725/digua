using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>收集 EF Core model 裡每張表的結構。</summary>
public sealed class SchemaTableCollector(EfCoreModel efCoreModel) : ICollector
{
    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        builder.AddSchemaTables(EfCoreSchema.CollectTables(repository.Compilations, repository.RepositoryRoot, efCoreModel));
    }
}
