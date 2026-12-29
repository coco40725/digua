using Digua.Extractor.CSharp.Reader;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>一次分析要跑的 collector，照順序排好；跨專案共用的索引先建一次再交給需要的 collector。</summary>
public static class CollectorSet
{
    public static IReadOnlyList<ICollector> Create(CompiledRepository repository)
    {
        var efCoreModel = EfCoreModel.Collect(repository.Compilations);
        var httpBaseAddresses = HttpBaseAddresses.Collect(repository.Compilations);
        var searchDefaultIndexes = SearchDefaultIndexes.Collect(repository.Compilations);
        var callers = new CallerIndex(repository.Compilations, repository.RepositoryRoot);
        var stringValues = CreateStringValues(repository, callers);
        var sqlText = new SqlTextResolver(callers, new FieldWrites(callers, repository.Compilations, repository.RepositoryRoot));

        return
        [
            new SourceCollector(efCoreModel, httpBaseAddresses, searchDefaultIndexes, stringValues, sqlText, DispatchIndex.Collect(repository.Compilations, repository.RepositoryRoot)),
            new SchemaTableCollector(efCoreModel),
            new GraphqlFieldCollector(),
            new GraphqlTestRequestCollector(),
            new DatabaseKindCollector(),
            new ArchitectureRuleCollector(),
            new TestCaseCollector(),
        ];
    }

    private static StringValueEvaluator CreateStringValues(CompiledRepository repository, CallerIndex callers)
    {
        var optionsSections = OptionsSections.Collect(repository.Compilations);
        var configuration = ConfigurationValues.Load(repository.RepositoryRoot);

        return new StringValueEvaluator(callers, optionsSections, configuration, repository.Compilations);
    }
}
