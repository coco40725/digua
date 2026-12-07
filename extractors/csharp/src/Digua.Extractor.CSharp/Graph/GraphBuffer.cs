using Digua.Extractor.CSharp.Model;

namespace Digua.Extractor.CSharp.Graph;

/// <summary>走訪過程中累積的 symbol、邊、斷點與外部呼叫，同一條邊、同一個外部呼叫只留一份。</summary>
public sealed class GraphBuffer
{
    private readonly Dictionary<string, SymbolEntry> symbolsById = new(StringComparer.Ordinal);
    private readonly Dictionary<(string From, string To, EdgeKind Kind), EdgeEntry> edgesByKey = [];
    private readonly List<UnresolvedEntry> unresolvedEntries = [];
    private readonly List<DbAccessEntry> dbAccessEntries = [];
    private readonly Dictionary<(string From, string Service, ExternalCallKind Kind, string Target), ExternalCallEntry> externalCallsByKey = [];

    public IEnumerable<SymbolEntry> Symbols => symbolsById.Values;

    public IEnumerable<EdgeEntry> Edges => edgesByKey.Values;

    public IReadOnlyList<UnresolvedEntry> Unresolved => unresolvedEntries;

    public IReadOnlyList<DbAccessEntry> DbAccess => dbAccessEntries;

    public IEnumerable<ExternalCallEntry> ExternalCalls => externalCallsByKey.Values;

    public bool HasSymbol(string id) => symbolsById.ContainsKey(id);

    public void AddSymbol(SymbolEntry symbol) => symbolsById.TryAdd(symbol.Id, symbol);

    public void AddEdge(EdgeEntry edge) => edgesByKey.TryAdd((edge.From, edge.To, edge.Kind), edge);

    public void AddUnresolved(UnresolvedEntry unresolved) => unresolvedEntries.Add(unresolved);

    public void AddDbAccess(DbAccessEntry dbAccess) => dbAccessEntries.Add(dbAccess);

    public void AddExternalCall(ExternalCallEntry externalCall) => externalCallsByKey.TryAdd((externalCall.From, externalCall.Service, externalCall.Kind, externalCall.Target), externalCall);
}
