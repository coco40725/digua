using System.Collections.Immutable;
using Digua.Extractor.CSharp.Build;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.Diagnostics;
using Microsoft.CodeAnalysis.Text;

namespace Digua.Extractor.CSharp.Roslyn;

/// <summary>用專案 build 時實際的 csc 參數重建同一份 Compilation。</summary>
public static class CompilationFactory
{
    public static Compilation Create(ProjectBuild build)
    {
        var arguments = CSharpCommandLineParser.Default.Parse(build.CompilerArguments, build.ProjectDirectory, sdkDirectory: null);
        var syntaxTrees = arguments.SourceFiles.Select(sourceFile => ParseSourceFile(sourceFile.Path, arguments)).ToList();
        var references = arguments.MetadataReferences
            .Select(reference => Path.GetFullPath(reference.Reference, arguments.BaseDirectory!))
            .Where(File.Exists)
            .Select(referencePath => (MetadataReference)MetadataReference.CreateFromFile(referencePath))
            .ToList();
        var compilation = CSharpCompilation.Create(arguments.CompilationName, syntaxTrees, references, arguments.CompilationOptions);

        return RunSourceGenerators(compilation, arguments);
    }

    private static SyntaxTree ParseSourceFile(string path, CSharpCommandLineArguments arguments)
    {
        using var stream = File.OpenRead(path);
        var text = SourceText.From(stream, arguments.Encoding, arguments.ChecksumAlgorithm);

        return CSharpSyntaxTree.ParseText(text, arguments.ParseOptions, path);
    }

    private static Compilation RunSourceGenerators(Compilation compilation, CSharpCommandLineArguments arguments)
    {
        var loader = new AnalyzerLoader();
        var generators = arguments.AnalyzerReferences
            .Select(reference => new AnalyzerFileReference(Path.GetFullPath(reference.FilePath, arguments.BaseDirectory!), loader))
            .SelectMany(LoadGenerators)
            .ToImmutableArray();

        if (generators.IsEmpty)
        {
            return compilation;
        }

        var driver = CSharpGeneratorDriver.Create(generators, parseOptions: arguments.ParseOptions as CSharpParseOptions);

        driver.RunGeneratorsAndUpdateCompilation(compilation, out var generatedCompilation, out _);

        return generatedCompilation;
    }

    private static IEnumerable<ISourceGenerator> LoadGenerators(AnalyzerFileReference reference)
    {
        try
        {
            return reference.GetGenerators(LanguageNames.CSharp);
        }
        catch (Exception loadError) when (loadError is BadImageFormatException or FileLoadException or FileNotFoundException or TypeLoadException)
        {
            Console.Error.WriteLine($"generator skipped: {reference.FullPath}: {loadError.Message}");

            return [];
        }
    }
}
