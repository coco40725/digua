using System.Collections.Immutable;
using Digua.Extractor.CSharp.Build;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.Diagnostics;
using Microsoft.CodeAnalysis.Text;

namespace Digua.Extractor.CSharp.Roslyn;

/// <summary>用專案 build 時實際的 csc 參數重建同一份 Compilation；repo 內專案的輸出用已建好的 Compilation 代替。</summary>
public static class CompilationFactory
{
    public static CSharpCommandLineArguments ParseArguments(ProjectBuild build)
    {
        return CSharpCommandLineParser.Default.Parse(build.CompilerArguments, build.ProjectDirectory, sdkDirectory: null);
    }

    public static IReadOnlyList<string> ListMissingReferenceNames(CSharpCommandLineArguments arguments)
    {
        return arguments.MetadataReferences
            .Select(reference => Path.GetFullPath(reference.Reference, arguments.BaseDirectory!))
            .Where(referencePath => !File.Exists(referencePath))
            .Select(referencePath => Path.GetFileNameWithoutExtension(referencePath))
            .ToList();
    }

    public static Compilation Create(CSharpCommandLineArguments arguments, IReadOnlyDictionary<string, Compilation> compilationsByAssembly)
    {
        var syntaxTrees = arguments.SourceFiles.Select(sourceFile => ParseSourceFile(sourceFile.Path, arguments)).ToList();
        var references = arguments.MetadataReferences
            .Select(reference => Path.GetFullPath(reference.Reference, arguments.BaseDirectory!))
            .Select(referencePath => CreateReference(referencePath, compilationsByAssembly))
            .OfType<MetadataReference>()
            .ToList();
        var compilation = CSharpCompilation.Create(arguments.CompilationName, syntaxTrees, references, arguments.CompilationOptions);

        return RunSourceGenerators(compilation, arguments);
    }

    private static MetadataReference? CreateReference(string referencePath, IReadOnlyDictionary<string, Compilation> compilationsByAssembly)
    {
        if (File.Exists(referencePath))
        {
            return MetadataReference.CreateFromFile(referencePath);
        }

        var assemblyName = Path.GetFileNameWithoutExtension(referencePath);

        return compilationsByAssembly.TryGetValue(assemblyName, out var compilation) ? compilation.ToMetadataReference() : null;
    }

    private static SyntaxTree ParseSourceFile(string path, CSharpCommandLineArguments arguments)
    {
        using var stream = File.OpenRead(path);
        var text = SourceText.From(stream, arguments.Encoding, arguments.ChecksumAlgorithm);

        return CSharpSyntaxTree.ParseText(text, ReadParseOptions(arguments), path);
    }

    private static CSharpParseOptions ReadParseOptions(CSharpCommandLineArguments arguments)
    {
        var parseOptions = arguments.ParseOptions;

        return parseOptions.DocumentationMode == DocumentationMode.None ? parseOptions.WithDocumentationMode(DocumentationMode.Parse) : parseOptions;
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

        var driver = CSharpGeneratorDriver.Create(generators, parseOptions: ReadParseOptions(arguments));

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
