using Digua.Extractor.CSharp.Reader;
using Digua.Extractor.CSharp.Snapshot;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>照專案順序走訪每份 Compilation 的原始檔，收集 symbol、邊、SQL、外部呼叫與斷點。</summary>
public sealed class SourceCollector(EfCoreModel efCoreModel, HttpBaseAddresses httpBaseAddresses, SearchDefaultIndexes searchDefaultIndexes, StringValueEvaluator stringValues, SqlTextResolver sqlText, DispatchIndex dispatch) : ICollector
{
    public void Collect(CompiledRepository repository, SnapshotBuilder builder)
    {
        foreach (var compilation in repository.CompilationsInProjectOrder)
        {
            CompilationWalker.WalkCompilation(compilation, repository.RepositoryRoot, builder, efCoreModel, httpBaseAddresses, searchDefaultIndexes, stringValues, sqlText, dispatch);
        }
    }
}
