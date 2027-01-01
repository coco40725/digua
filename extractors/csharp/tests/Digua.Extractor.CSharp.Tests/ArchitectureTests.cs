using System.Text.RegularExpressions;

namespace Digua.Extractor.CSharp.Tests;

[Trait("Kind", "結構防線")]
public sealed class ArchitectureTests
{
    private const string RootNamespace = "Digua.Extractor.CSharp";
    private static readonly string[] Layers = ["Reader", "Collectors", "Snapshot"];

    public static TheoryData<string, string> ForbiddenReferences => new()
    {
        { "Reader", "Collectors" },
        { "Reader", "Snapshot" },
        { "Reader", "ExtractionRun" },
        { "Snapshot", "Reader" },
        { "Snapshot", "Collectors" },
        { "Snapshot", "ExtractionRun" },
        { "Collectors", "ExtractionRun" },
    };

    [Theory]
    [MemberData(nameof(ForbiddenReferences))]
    public void Layer_DoesNotReferenceAForbiddenLayer(string layer, string forbidden)
    {
        var pattern = new Regex($@"(CSharp\.{forbidden}\b|\b{forbidden}\.)");
        var offenders = ListSourceFiles(layer)
            .Where(path => pattern.IsMatch(ReadCode(path)))
            .Select(Path.GetFileName)
            .ToList();

        Assert.Empty(offenders);
    }

    [Fact]
    public void EveryLayerFile_DeclaresTheNamespaceOfItsFolder()
    {
        var misplaced = Layers
            .SelectMany(layer => ListSourceFiles(layer).Select(path => (Layer: layer, Path: path)))
            .Where(file => !ReadCode(file.Path).Contains($"namespace {RootNamespace}.{file.Layer};", StringComparison.Ordinal))
            .Select(file => Path.GetFileName(file.Path))
            .ToList();

        Assert.NotEmpty(ListSourceFiles("Reader"));
        Assert.Empty(misplaced);
    }

    [Fact]
    public void NoFile_ImportsALayerGlobally()
    {
        var sourceRoot = FindSourceRoot();
        var globalImports = Directory.EnumerateFiles(sourceRoot, "*.cs*", SearchOption.AllDirectories)
            .Where(path => !IsBuildOutput(sourceRoot, path))
            .Where(path => Regex.IsMatch(File.ReadAllText(path), $@"(global using|<Using Include=""){Regex.Escape(RootNamespace)}\."))
            .Select(Path.GetFileName)
            .ToList();

        Assert.Empty(globalImports);
    }

    private static IReadOnlyList<string> ListSourceFiles(string layer)
    {
        return Directory.EnumerateFiles(Path.Combine(FindSourceRoot(), layer), "*.cs", SearchOption.AllDirectories).ToList();
    }

    private static string ReadCode(string path)
    {
        var lines = File.ReadLines(path).Where(line => !line.TrimStart().StartsWith("//", StringComparison.Ordinal));

        return string.Join('\n', lines);
    }

    private static bool IsBuildOutput(string sourceRoot, string path)
    {
        var segments = Path.GetRelativePath(sourceRoot, path).Split(Path.DirectorySeparatorChar);

        return segments.Contains("obj") || segments.Contains("bin");
    }

    private static string FindSourceRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "src", RootNamespace);

            if (Directory.Exists(candidate))
            {
                return candidate;
            }
        }

        throw new DirectoryNotFoundException($"src/{RootNamespace} not found above the test output directory");
    }
}
