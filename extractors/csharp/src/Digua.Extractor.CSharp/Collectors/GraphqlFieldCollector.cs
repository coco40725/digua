using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>收集 HotChocolate schema 裡每個欄位回傳的型別。</summary>
public sealed class GraphqlFieldCollector : ICollector
{
    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        builder.AddGraphqlFields(GraphqlFieldTypes.Collect(repository.Compilations));
    }
}
