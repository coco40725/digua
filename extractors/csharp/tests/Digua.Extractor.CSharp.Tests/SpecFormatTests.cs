using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Digua.Extractor.CSharp.Tests;

[Trait("Kind", "結構防線")]
public sealed class SpecFormatTests
{
    private const string SpecsNamespace = "Digua.Extractor.CSharp.Tests.Specs";
    private static readonly string[] PlainKinds = ["計算細節", "格式契約", "結構防線"];
    private static readonly string RepositoryRoot = FindRepositoryRoot();
    private static readonly Dictionary<string, string> Folders = ReadFolders();
    private static readonly HashSet<string> PendingFiles = [.. File.ReadAllLines(Path.Combine(RepositoryRoot, "docs/test-specs/pending.txt")).Select(line => Path.GetFileName(line))];

    private static IEnumerable<Type> TestClasses => typeof(SpecFormatTests).Assembly.GetTypes().Where(type => ListTests(type).Count > 0);

    [Fact]
    public void EveryTestClass_NamesItsFeatureRuleAndExamplesOrItsKind()
    {
        var problems = TestClasses.Where(type => !IsPending(type)).SelectMany(ListProblems).ToList();

        Assert.NotEmpty(TestClasses);
        Assert.Empty(problems);
    }

    [Fact]
    public void RewrittenClass_IsRemovedFromThePendingList()
    {
        Assert.Empty(TestClasses.Where(type => IsPending(type) && !ListProblems(type).Any()).Select(type => type.Name));
    }

    [Fact]
    public void Rule_BelongsToOneFeature()
    {
        var sharedRules = TestClasses
            .Where(type => FindTrait(type, "Rule") is not null)
            .GroupBy(type => FindTrait(type, "Rule"))
            .Where(group => group.Select(type => FindTrait(type, "Feature")).Distinct().Count() > 1)
            .Select(group => group.Key);

        Assert.Empty(sharedRules);
    }

    [Theory]
    [InlineData(typeof(UnlabelledExample))]
    [InlineData(typeof(UnknownFeatureExample))]
    [InlineData(typeof(EnglishExample))]
    [InlineData(typeof(UnknownKindExample))]
    public void WrongFormat_IsReported(Type example)
    {
        Assert.NotEmpty(ListProblems(example));
    }

    private static bool IsPending(Type type)
    {
        return PendingFiles.Contains($"{type.Name}.cs");
    }

    private static IEnumerable<string> ListProblems(Type type)
    {
        if (FindTrait(type, "Kind") is { } kind)
        {
            return PlainKinds.Contains(kind) ? [] : [$"{type.Name}：不認得的類別 {kind}"];
        }

        if (FindTrait(type, "Feature") is not { } feature || FindTrait(type, "Rule") is not { } rule)
        {
            return [$"{type.Name}：要標 Feature 和 Rule，或標 Kind"];
        }

        var examples = ListTests(type)
            .Where(test => !IsChineseSentence(test.DisplayName))
            .Select(test => $"{type.Name}.{test.Method}：DisplayName 要寫中文例子，句尾不加句號");

        return [.. ListRuleProblems(type, feature, rule), .. examples];
    }

    private static IEnumerable<string> ListRuleProblems(Type type, string feature, string rule)
    {
        if (!Folders.TryGetValue(feature, out var folder))
        {
            return [$"{type.Name}：功能 {feature} 不在 docs/test-specs/features.json"];
        }

        var expectedNamespace = $"{SpecsNamespace}.{folder}";

        if (type.Namespace != expectedNamespace)
        {
            return [$"{type.Name}：功能 {feature} 的測試放在 {expectedNamespace}"];
        }

        return IsChineseSentence(rule) ? [] : [$"{type.Name}：規則要寫成一句中文，句尾不加句號"];
    }

    private static List<(string Method, string? DisplayName)> ListTests(Type type)
    {
        return type.GetMethods()
            .Select(method => (method.Name, Fact: method.GetCustomAttribute<FactAttribute>()))
            .Where(test => test.Fact is not null)
            .Select(test => (test.Name, (string?)test.Fact!.DisplayName))
            .ToList();
    }

    private static string? FindTrait(Type type, string name)
    {
        return type.GetCustomAttributesData()
            .Where(attribute => attribute.AttributeType == typeof(TraitAttribute))
            .Select(attribute => attribute.ConstructorArguments)
            .FirstOrDefault(arguments => (string?)arguments[0].Value == name)?[1].Value as string;
    }

    private static bool IsChineseSentence(string? text)
    {
        return text is not null && Regex.IsMatch(text, "[\u4e00-\u9fff]") && !text.EndsWith('。');
    }

    private static Dictionary<string, string> ReadFolders()
    {
        using var document = JsonDocument.Parse(File.ReadAllText(Path.Combine(RepositoryRoot, "docs/test-specs/features.json")));

        return document.RootElement.EnumerateArray().ToDictionary(
            feature => feature.GetProperty("name").GetString()!,
            feature => string.Concat(feature.GetProperty("folder").GetString()!.Split('-').Select(word => char.ToUpperInvariant(word[0]) + word[1..])));
    }

    private static string FindRepositoryRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);

        while (directory is not null && !File.Exists(Path.Combine(directory.FullName, "docs/test-specs/features.json")))
        {
            directory = directory.Parent;
        }

        return directory?.FullName ?? throw new InvalidOperationException("docs/test-specs/features.json was not found above the test output");
    }

    private sealed class UnlabelledExample;

    [Trait("Feature", "找東西")]
    [Trait("Rule", "列得出來")]
    private sealed class UnknownFeatureExample;

    [Trait("Feature", "搜尋")]
    [Trait("Rule", "listed")]
    private sealed class EnglishExample;

    [Trait("Kind", "其他")]
    private sealed class UnknownKindExample;
}
