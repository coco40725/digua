using System.Text.RegularExpressions;
using Digua.Extractor.CSharp.Snapshot;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>判斷一個測試的種類，並交出判斷依據：從測試一路經過哪些成員、碰到什麼。</summary>
public sealed partial class TestLevels(ProgramMembers members, TestStarts starts)
{
    public (TestLevel Level, TestProofEntry? Proof) FindLevel(IMethodSymbol method)
    {
        var trace = RunTrace(method, new HashSet<string>(StringComparer.Ordinal));
        var needsMocks = trace.MockedTypes.Count > 0 && ClassifyTrace(trace).Level != TestLevel.Unit;

        return ClassifyTrace(needsMocks ? RunTrace(method, trace.MockedTypes) : trace);
    }

    private TestTrace RunTrace(IMethodSymbol method, IReadOnlySet<string> mockedTypes)
    {
        var trace = new TestTrace(members, mockedTypes, CreateAssemblyPrefix(method));

        trace.AddMember(SymbolIds.CreateId(method), null);

        foreach (var startedType in starts.ListStartedTypes(method.ContainingType))
        {
            trace.StartType(startedType, null);
        }

        trace.Run();

        return trace;
    }

    private static string CreateAssemblyPrefix(IMethodSymbol method) => $"{SymbolIds.CreateId(method).Split(":M:")[0]}:";

    private static (TestLevel Level, TestProofEntry? Proof) ClassifyTrace(TestTrace trace)
    {
        if (FindDecidingTouch(trace) is { } kind)
        {
            var level = kind == TestTouchKind.Browser ? TestLevel.E2e : TestLevel.Integration;

            return (trace.IsGuessed(kind) ? TestLevel.Unknown : level, CreateProof(trace, kind));
        }

        if (trace.FindTouch(TestTouchKind.Unrecognized) is not null)
        {
            return (TestLevel.Unknown, CreateProof(trace, TestTouchKind.Unrecognized));
        }

        return (trace.HasUnresolvedCall ? TestLevel.Unknown : TestLevel.Unit, null);
    }

    private static TestTouchKind? FindDecidingTouch(TestTrace trace)
    {
        var touchedKinds = new[] { TestTouchKind.Browser, TestTouchKind.Connection, TestTouchKind.HttpSend }.Where(kind => trace.FindTouch(kind) is not null && (kind != TestTouchKind.HttpSend || SendsRealHttp(trace)));

        return touchedKinds.OrderBy(trace.IsGuessed).Select(kind => (TestTouchKind?)kind).FirstOrDefault();
    }

    private static bool SendsRealHttp(TestTrace trace)
    {
        var isFaked = trace.FindTouch(TestTouchKind.HttpFake) is not null || trace.MockedTypes.Any(typeId => typeId.EndsWith("System.Net.Http.HttpMessageHandler", StringComparison.Ordinal));

        return !isFaked && trace.FindTouch(TestTouchKind.HttpClient) is not null && trace.FindTouch(TestTouchKind.HttpSend) is not null;
    }

    private static TestProofEntry CreateProof(TestTrace trace, TestTouchKind kind)
    {
        var steps = trace.ListSteps(kind).Select(DescribeMember).Distinct(StringComparer.Ordinal).ToList();

        return new TestProofEntry(steps, trace.FindTouch(kind)!.Target);
    }

    private static string DescribeMember(string id)
    {
        var path = MemberPathPattern().Match(id).Groups["path"].Value;
        var isType = id.Contains(":T:", StringComparison.Ordinal);
        var parts = path.Split('.');
        var ownerParts = parts[^1] is "#ctor" or "#cctor" || isType ? parts.SkipLast(isType ? 0 : 1).TakeLast(1) : parts.TakeLast(2);

        return string.Join('.', ownerParts);
    }

    [GeneratedRegex(@"^cs:[^:]*:\w:(?<path>[^(~`]*?)(?:#static)?(?:[(~`]|$)")]
    private static partial Regex MemberPathPattern();
}
