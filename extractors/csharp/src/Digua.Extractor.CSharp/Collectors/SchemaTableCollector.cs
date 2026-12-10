using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>收集 EF Core model 裡每張表的結構，再補上不屬於 EF Core、但類別上寫了 [Table] 的表。</summary>
public sealed class SchemaTableCollector(EfCoreModel efCoreModel) : ICollector
{
    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        var efCoreTables = EfCoreSchema.CollectTables(repository.Compilations, repository.RepositoryRoot, efCoreModel);
        var attributeTables = EntityAttributeSchema.CollectTables(repository.Compilations, repository.RepositoryRoot, efCoreTables);

        builder.AddSchemaTables(efCoreTables);
        builder.AddSchemaTables(attributeTables);
    }
}
