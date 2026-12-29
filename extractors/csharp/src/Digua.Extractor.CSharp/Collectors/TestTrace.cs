using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>追一個測試跑起來會經過的程式：介面和虛擬方法只走到路上真的建立或註冊過的型別，被 mock 換掉的不會走進去；實作不是測試自己建立的，只算猜測。</summary>
public sealed class TestTrace(ProgramMembers members, IReadOnlySet<string> mockedTypes, string testAssemblyPrefix)
{
    private readonly Dictionary<string, string?> previousById = new(StringComparer.Ordinal);
    private readonly HashSet<string> guessedIds = new(StringComparer.Ordinal);
    private readonly Queue<string> pendingIds = new();
    private readonly Queue<(string Id, string PreviousId)> pendingGuesses = new();
    private readonly Dictionary<string, bool> createdByTestByType = new(StringComparer.Ordinal);
    private readonly Dictionary<string, HashSet<string>> implementationsByMember = new(StringComparer.Ordinal);
    private readonly HashSet<string> testImplementations = new(StringComparer.Ordinal);
    private readonly string[] mockedMemberPrefixes = mockedTypes.Select(CreateMemberPrefix).ToArray();
    private readonly Dictionary<string, (string Id, TestTouch Touch)> touchesByKind = new(StringComparer.Ordinal);

    public bool HasUnresolvedCall { get; private set; }

    public HashSet<string> MockedTypes { get; } = new(StringComparer.Ordinal);

    public void AddMember(string id, string? previousId)
    {
        if (!IsMocked(id) && previousById.TryAdd(id, previousId))
        {
            pendingIds.Enqueue(id);

            if (previousId is not null && guessedIds.Contains(previousId))
            {
                guessedIds.Add(id);
            }
        }
    }

    public void StartType(INamedTypeSymbol type, string? previousId)
    {
        var typeId = SymbolIds.CreateId(type);

        RecordTouches(typeId, previousId, type.InstanceConstructors.Take(1).Select(TestTouches.FindCreation).OfType<TestTouch>());
        CreateType(typeId, previousId, true);

        foreach (var constructor in type.InstanceConstructors)
        {
            AddMember(SymbolIds.CreateId(constructor), typeId);
        }

        for (var current = type; current is not null; current = current.BaseType)
        {
            foreach (var setup in current.GetMembers().OfType<IMethodSymbol>().Where(TestAttributes.IsSetup))
            {
                AddMember(SymbolIds.CreateId(setup), typeId);
            }
        }
    }

    public void Run()
    {
        VisitPending();

        while (pendingGuesses.TryDequeue(out var guess))
        {
            if (!IsMocked(guess.Id) && previousById.TryAdd(guess.Id, guess.PreviousId))
            {
                guessedIds.Add(guess.Id);
                pendingIds.Enqueue(guess.Id);
            }

            VisitPending();
        }
    }

    public TestTouch? FindTouch(TestTouchKind kind) => touchesByKind.TryGetValue(kind.ToString(), out var found) ? found.Touch : null;

    public bool IsGuessed(TestTouchKind kind) => touchesByKind.TryGetValue(kind.ToString(), out var found) && guessedIds.Contains(found.Id);

    public IReadOnlyList<string> ListSteps(TestTouchKind kind)
    {
        var steps = new List<string>();

        for (var id = touchesByKind.GetValueOrDefault(kind.ToString()).Id; id is not null; id = previousById.GetValueOrDefault(id))
        {
            steps.Insert(0, id);
        }

        return steps;
    }

    private void VisitPending()
    {
        while (pendingIds.TryDequeue(out var id))
        {
            VisitMember(id);
        }
    }

    private void VisitMember(string id)
    {
        var facts = members.GetFacts(id);
        var isTestCode = !guessedIds.Contains(id) && id.StartsWith(testAssemblyPrefix, StringComparison.Ordinal);

        MockedTypes.UnionWith(facts.MockedTypes);
        HasUnresolvedCall |= facts.HasUnresolvedCall;
        RecordTouches(id, previousById[id], facts.Touches);

        foreach (var typeId in facts.CreatedTypes)
        {
            CreateType(typeId, id, isTestCode);
        }

        foreach (var typeId in facts.RegisteredTypes)
        {
            AddLiveType(typeId, isTestCode);
        }

        foreach (var calledId in facts.Calls)
        {
            AddMember(members.NormalizeCall(calledId), id);
        }

        foreach (var implementationId in implementationsByMember.GetValueOrDefault(id) ?? [])
        {
            AddImplementationCall(implementationId, id);
        }
    }

    private void CreateType(string typeId, string? previousId, bool isTestCode)
    {
        AddMember(typeId, previousId);
        AddLiveType(typeId, isTestCode);

        if (members.FindType(typeId)?.BaseType is not { SpecialType: SpecialType.None } baseType)
        {
            return;
        }

        var baseId = SymbolIds.CreateId(baseType);
        var implicitStart = baseType.InstanceConstructors.FirstOrDefault(constructor => constructor.Parameters.IsEmpty);

        CreateType(baseId, typeId, isTestCode);

        if (implicitStart is not null)
        {
            AddMember(SymbolIds.CreateId(implicitStart), baseId);
        }
    }

    private void AddLiveType(string typeId, bool isTestCode)
    {
        var isKnown = createdByTestByType.TryGetValue(typeId, out var wasTestCode);

        if (members.FindType(typeId) is null || (isKnown && (wasTestCode || !isTestCode)))
        {
            return;
        }

        createdByTestByType[typeId] = isTestCode;

        foreach (var (memberId, implementationId) in members.GetImplementations(typeId))
        {
            AddImplementation(memberId, implementationId, typeId);
        }
    }

    private void AddImplementation(string memberId, string implementationId, string typeId)
    {
        if (!implementationsByMember.TryGetValue(memberId, out var implementationIds))
        {
            implementationIds = new HashSet<string>(StringComparer.Ordinal);
            implementationsByMember[memberId] = implementationIds;
        }

        implementationIds.Add(implementationId);

        if (createdByTestByType[typeId])
        {
            testImplementations.Add(implementationId);
        }

        if (previousById.ContainsKey(memberId))
        {
            AddImplementationCall(implementationId, memberId);
        }
    }

    private void AddImplementationCall(string implementationId, string memberId)
    {
        if (testImplementations.Contains(implementationId))
        {
            AddMember(implementationId, memberId);
        }
        else
        {
            pendingGuesses.Enqueue((implementationId, memberId));
        }
    }

    private bool IsMocked(string memberId) => mockedMemberPrefixes.Any(prefix => memberId.StartsWith(prefix, StringComparison.Ordinal));

    private static string CreateMemberPrefix(string typeId) => $"{typeId.Replace(":T:", ":M:", StringComparison.Ordinal)}.";

    private void RecordTouches(string id, string? previousId, IEnumerable<TestTouch> touches)
    {
        foreach (var touch in touches)
        {
            previousById.TryAdd(id, previousId);
            touchesByKind.TryAdd(touch.Kind.ToString(), (id, touch));
        }
    }
}
