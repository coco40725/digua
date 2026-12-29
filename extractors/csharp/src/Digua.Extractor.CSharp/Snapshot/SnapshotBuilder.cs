namespace Digua.Extractor.CSharp.Snapshot;

/// <summary>累積一份快照的內容，同一條邊、同一個外部呼叫只留一份；最後排好順序組成快照。</summary>
public sealed class SnapshotBuilder
{
    private const int SchemaVersion = 1;

    private readonly List<ProjectEntry> projects = [];
    private readonly Dictionary<string, SymbolEntry> symbolsById = new(StringComparer.Ordinal);
    private readonly Dictionary<string, TypeDeclarationEntry> typeDeclarationsById = new(StringComparer.Ordinal);
    private readonly Dictionary<(string From, string To, EdgeKind Kind), EdgeEntry> edgesByKey = [];
    private readonly List<UnresolvedEntry> unresolvedEntries = [];
    private readonly List<DbAccessEntry> dbAccessEntries = [];
    private readonly List<OutboundRequestEntry> outboundRequests = [];
    private readonly Dictionary<(string From, string Service, ExternalCallKind Kind, string Target), ExternalCallEntry> externalCallsByKey = [];
    private readonly List<SchemaTableEntry> schemaTables = [];
    private readonly List<GraphqlFieldEntry> graphqlFields = [];
    private readonly List<string> databaseKinds = [];
    private readonly List<BoundaryConfigEntry> boundaryConfigs = [];
    private readonly Dictionary<(string From, string Via, string To), DispatchEntry> dispatchesByKey = [];
    private readonly Dictionary<(string From, string Table), EntityChangeEntry> entityChangesByKey = [];
    private readonly List<TestCaseEntry> testCases = [];
    private readonly SortedSet<string> entitySaves = new(StringComparer.Ordinal);

    public bool HasSymbol(string id) => symbolsById.ContainsKey(id);

    public void AddProject(ProjectEntry project) => projects.Add(project);

    public void AddSymbol(SymbolEntry symbol) => symbolsById.TryAdd(symbol.Id, symbol);

    public void AddTypeDeclaration(TypeDeclarationEntry declaration)
    {
        var known = typeDeclarationsById.GetValueOrDefault(declaration.Id);

        if (known is null || IsEarlier(declaration.Location, known.Location))
        {
            typeDeclarationsById[declaration.Id] = declaration;
        }
    }

    public void AddEdge(EdgeEntry edge) => edgesByKey.TryAdd((edge.From, edge.To, edge.Kind), edge);

    public void AddUnresolved(UnresolvedEntry unresolved) => unresolvedEntries.Add(unresolved);

    public void AddDbAccess(DbAccessEntry dbAccess) => dbAccessEntries.Add(dbAccess);

    public void AddOutboundRequest(OutboundRequestEntry request) => outboundRequests.Add(request);

    public void AddExternalCall(ExternalCallEntry externalCall) => externalCallsByKey.TryAdd((externalCall.From, externalCall.Service, externalCall.Kind, externalCall.Target), externalCall);

    public void AddSchemaTables(IEnumerable<SchemaTableEntry> tables) => schemaTables.AddRange(tables);

    public void AddGraphqlFields(IEnumerable<GraphqlFieldEntry> fields) => graphqlFields.AddRange(fields);

    public void AddDatabaseKinds(IEnumerable<string> kinds) => databaseKinds.AddRange(kinds);

    public void AddBoundaryConfig(BoundaryConfigEntry config) => boundaryConfigs.Add(config);

    public void AddDispatch(DispatchEntry dispatch) => dispatchesByKey.TryAdd((dispatch.From, dispatch.Via, dispatch.To), dispatch);

    public void AddEntityChange(EntityChangeEntry change) => entityChangesByKey.TryAdd((change.From, change.Table), change);

    public void AddEntitySave(string ownerId) => entitySaves.Add(ownerId);

    public void AddTestCase(TestCaseEntry testCase) => testCases.Add(testCase);

    public SnapshotDocument Build(string revision, ExtractorIdentity identity)
    {
        var symbols = symbolsById.Values.OrderBy(symbol => symbol.Id, StringComparer.Ordinal).ToList();
        var typeDeclarations = typeDeclarationsById.Values.OrderBy(declaration => declaration.Id, StringComparer.Ordinal).ToList();
        var externalCalls = externalCallsByKey.Values.OrderBy(call => call.From, StringComparer.Ordinal).ThenBy(call => call.Target, StringComparer.Ordinal).ToList();

        return new SnapshotDocument(SchemaVersion, revision, identity, [.. projects], symbols, typeDeclarations, ListAnalyzedEdges(), [.. dbAccessEntries], [.. unresolvedEntries], [.. outboundRequests], externalCalls, [.. schemaTables], [.. graphqlFields], [.. databaseKinds], ListBoundaryConfigs(), ListDispatches(), ListEntityChanges(), entitySaves.Count == 0 ? null : [.. entitySaves], ListTestCases());
    }

    private List<BoundaryConfigEntry>? ListBoundaryConfigs()
    {
        return boundaryConfigs.Count == 0
            ? null
            : boundaryConfigs.OrderBy(config => config.Path, StringComparer.Ordinal).ThenBy(config => config.Tool, StringComparer.Ordinal).ToList();
    }

    private List<DispatchEntry>? ListDispatches()
    {
        return dispatchesByKey.Count == 0
            ? null
            : dispatchesByKey.Values.OrderBy(dispatch => dispatch.From, StringComparer.Ordinal).ThenBy(dispatch => dispatch.Via, StringComparer.Ordinal).ThenBy(dispatch => dispatch.To, StringComparer.Ordinal).ToList();
    }

    private List<EntityChangeEntry>? ListEntityChanges()
    {
        return entityChangesByKey.Count == 0
            ? null
            : entityChangesByKey.Values.OrderBy(change => change.From, StringComparer.Ordinal).ThenBy(change => change.Table, StringComparer.Ordinal).ToList();
    }

    private List<TestCaseEntry>? ListTestCases()
    {
        return testCases.Count == 0
            ? null
            : testCases.DistinctBy(testCase => testCase.Id, StringComparer.Ordinal).OrderBy(testCase => testCase.Location.Path, StringComparer.Ordinal).ThenBy(testCase => testCase.Location.StartLine).ToList();
    }

    private static bool IsEarlier(SourceLocation candidate, SourceLocation known)
    {
        var pathOrder = string.CompareOrdinal(candidate.Path, known.Path);

        return pathOrder < 0 || (pathOrder == 0 && candidate.StartLine < known.StartLine);
    }

    private List<EdgeEntry> ListAnalyzedEdges()
    {
        var analyzedAssemblies = projects
            .Where(project => project.Status == ProjectStatus.Analyzed && project.Assembly is not null)
            .Select(project => project.Assembly!)
            .ToHashSet(StringComparer.Ordinal);

        return edgesByKey.Values
            .Where(edge => analyzedAssemblies.Contains(SymbolIds.FindAssemblyName(edge.To) ?? string.Empty))
            .OrderBy(edge => edge.From, StringComparer.Ordinal)
            .ThenBy(edge => edge.To, StringComparer.Ordinal)
            .ToList();
    }
}
