using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>認得 xUnit、NUnit、MSTest、TUnit 的標記：哪個方法是測試、叫什麼、有沒有跳過、哪些方法會先跑。</summary>
public static class TestAttributes
{
    private static readonly HashSet<string> TestMarks = new(StringComparer.Ordinal)
    {
        "Xunit.FactAttribute",
        "NUnit.Framework.TestAttribute",
        "NUnit.Framework.TestCaseAttribute",
        "NUnit.Framework.TestCaseSourceAttribute",
        "NUnit.Framework.TheoryAttribute",
        "Microsoft.VisualStudio.TestTools.UnitTesting.TestMethodAttribute",
        "TUnit.Core.TestAttribute",
    };

    private static readonly HashSet<string> SetupMarks = new(StringComparer.Ordinal)
    {
        "NUnit.Framework.SetUpAttribute",
        "NUnit.Framework.OneTimeSetUpAttribute",
        "Microsoft.VisualStudio.TestTools.UnitTesting.TestInitializeAttribute",
        "Microsoft.VisualStudio.TestTools.UnitTesting.ClassInitializeAttribute",
        "TUnit.Core.BeforeAttribute",
    };

    private static readonly HashSet<string> SkipMarks = new(StringComparer.Ordinal) { "NUnit.Framework.IgnoreAttribute", "Microsoft.VisualStudio.TestTools.UnitTesting.IgnoreAttribute", "TUnit.Core.SkipAttribute" };
    private static readonly string[] TitleArguments = ["DisplayName", "TestName", "Description"];

    public static bool IsTest(IMethodSymbol method) => method.GetAttributes().Any(IsTestMark);

    public static bool IsSetup(IMethodSymbol method) => method.GetAttributes().Any(attribute => HasMark(attribute, SetupMarks)) || IsAsyncLifetimeStart(method);

    public static string? FindTitle(IMethodSymbol method)
    {
        var marks = method.GetAttributes().Where(IsTestMark).ToList();
        var namedTitles = TitleArguments.SelectMany(name => marks.Select(mark => FindNamedText(mark, name)));

        return namedTitles.FirstOrDefault(title => !string.IsNullOrWhiteSpace(title));
    }

    public static string? FindSkipReason(IMethodSymbol method)
    {
        var skipNotes = method.GetAttributes().Where(IsTestMark).Select(mark => FindNamedText(mark, "Skip"));
        var ignoreNotes = method.GetAttributes().Concat(method.ContainingType.GetAttributes()).Where(attribute => HasMark(attribute, SkipMarks)).Select(ReadFirstText);

        return skipNotes.Concat(ignoreNotes).FirstOrDefault(note => note is not null);
    }

    public static bool HasMark(AttributeData attribute, IReadOnlySet<string> marks)
    {
        for (var current = attribute.AttributeClass; current is not null; current = current.BaseType)
        {
            if (marks.Contains(current.ToDisplayString()))
            {
                return true;
            }
        }

        return false;
    }

    private static bool IsTestMark(AttributeData attribute) => HasMark(attribute, TestMarks);

    private static bool IsAsyncLifetimeStart(IMethodSymbol method)
    {
        return method is { Name: "InitializeAsync", Parameters.IsEmpty: true } && method.ContainingType.AllInterfaces.Any(contract => contract.ToDisplayString() == "Xunit.IAsyncLifetime");
    }

    private static string? FindNamedText(AttributeData attribute, string name)
    {
        return attribute.NamedArguments.Where(argument => argument.Key == name).Select(argument => argument.Value.Value as string).FirstOrDefault();
    }

    private static string ReadFirstText(AttributeData attribute) => attribute.ConstructorArguments.Select(argument => argument.Value as string).FirstOrDefault() ?? string.Empty;
}
