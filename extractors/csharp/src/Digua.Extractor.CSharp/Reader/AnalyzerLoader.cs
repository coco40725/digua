using System.Reflection;
using System.Runtime.Loader;
using Microsoft.CodeAnalysis;

namespace Digua.Extractor.CSharp.Reader;

/// <summary>載入專案用到的 source generator，每個目錄一個載入環境。</summary>
public sealed class AnalyzerLoader : IAnalyzerAssemblyLoader
{
    private readonly Dictionary<string, DirectoryLoadContext> contextsByDirectory = new(StringComparer.Ordinal);

    public void AddDependencyLocation(string fullPath)
    {
    }

    public Assembly LoadFromPath(string fullPath)
    {
        var directory = Path.GetDirectoryName(fullPath) ?? string.Empty;

        if (!contextsByDirectory.TryGetValue(directory, out var context))
        {
            context = new DirectoryLoadContext(directory);
            contextsByDirectory[directory] = context;
        }

        return context.LoadFromAssemblyPath(fullPath);
    }

    private sealed class DirectoryLoadContext(string directory) : AssemblyLoadContext($"analyzers:{directory}")
    {
        protected override Assembly? Load(AssemblyName assemblyName)
        {
            if (assemblyName.Name is null || assemblyName.Name.StartsWith("Microsoft.CodeAnalysis", StringComparison.Ordinal))
            {
                return null;
            }

            var candidatePath = Path.Combine(directory, assemblyName.Name + ".dll");

            return File.Exists(candidatePath) ? LoadFromAssemblyPath(candidatePath) : null;
        }
    }
}
