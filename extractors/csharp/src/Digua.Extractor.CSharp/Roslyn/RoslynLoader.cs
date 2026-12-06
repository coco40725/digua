using System.Reflection;
using System.Runtime.Loader;

namespace Digua.Extractor.CSharp.Roslyn;

/// <summary>從被分析專案所用 SDK 的 bincore 目錄載入 Roslyn。</summary>
public static class RoslynLoader
{
    private static string? registeredDirectory;

    public static void UseSdkRoslyn(string roslynTargetsPath)
    {
        var directory = Path.Combine(roslynTargetsPath, "bincore");

        if (!File.Exists(Path.Combine(directory, "Microsoft.CodeAnalysis.CSharp.dll")))
        {
            throw new InvalidOperationException($"no Roslyn compiler under {directory}; .NET SDK 8.0 or newer is required");
        }

        if (registeredDirectory is not null)
        {
            return;
        }

        registeredDirectory = directory;
        AssemblyLoadContext.Default.Resolving += ResolveRoslynAssembly;
    }

    private static Assembly? ResolveRoslynAssembly(AssemblyLoadContext context, AssemblyName assemblyName)
    {
        if (registeredDirectory is null || assemblyName.Name is null || !assemblyName.Name.StartsWith("Microsoft.CodeAnalysis", StringComparison.Ordinal))
        {
            return null;
        }

        var cultureDirectory = string.IsNullOrEmpty(assemblyName.CultureName) ? registeredDirectory : Path.Combine(registeredDirectory, assemblyName.CultureName);
        var candidatePath = Path.Combine(cultureDirectory, assemblyName.Name + ".dll");

        return File.Exists(candidatePath) ? context.LoadFromAssemblyPath(candidatePath) : null;
    }
}
