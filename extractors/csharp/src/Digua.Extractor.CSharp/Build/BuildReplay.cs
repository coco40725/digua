using System.Diagnostics;
using System.Text.Json;

namespace Digua.Extractor.CSharp.Build;

/// <summary>跑專案自己的 dotnet build 但不實際編譯，取回它的 csc 參數；repo 內的分析器專案另外真的編譯。</summary>
public static class BuildReplay
{
    private const int FailureSummaryLength = 3000;
    private static readonly TimeSpan BuildTimeout = TimeSpan.FromMinutes(15);

    public static BuildOutcome RunBuild(string projectPath, string artifactsDirectory)
    {
        var resultPath = Path.Combine(artifactsDirectory, Path.GetFileNameWithoutExtension(projectPath) + ".build.json");
        var arguments = CreateBuildArguments(projectPath, artifactsDirectory, resultPath);
        var (exitCode, output) = RunDotnet(arguments);

        if (exitCode != 0 || !File.Exists(resultPath))
        {
            return new BuildOutcome(projectPath, null, SummarizeFailure(output));
        }

        var build = ReadBuildResult(projectPath, resultPath);

        return new BuildOutcome(projectPath, build, build.CompilerArguments.Count == 0 ? "build ran no C# compiler" : null);
    }

    private static List<string> CreateBuildArguments(string projectPath, string artifactsDirectory, string resultPath)
    {
        return
        [
            "build", projectPath,
            "--artifacts-path", artifactsDirectory,
            "-t:Compile",
            "-p:BuildProjectReferences=false",
            "-p:SkipCompilerExecution=true",
            "-p:ProvideCommandLineArgs=true",
            "-p:NuGetAudit=false",
            "-p:UseSharedCompilation=false",
            "-p:TreatWarningsAsErrors=false",
            "-nodeReuse:false",
            "--disable-build-servers",
            "--nologo",
            "--verbosity", "quiet",
            "-getItem:CscCommandLineArgs",
            "-getProperty:RoslynTargetsPath",
            "-getProperty:MSBuildProjectDirectory",
            "-getResultOutputFile:" + resultPath,
        ];
    }

    public static void CompileProject(string projectPath, string artifactsDirectory)
    {
        var (exitCode, output) = RunDotnet(["build", projectPath, "--artifacts-path", artifactsDirectory, "-p:NuGetAudit=false", "-p:TreatWarningsAsErrors=false", "-nodeReuse:false", "--disable-build-servers", "--nologo", "--verbosity", "quiet"]);

        if (exitCode != 0)
        {
            Console.Error.WriteLine($"analyzer project {projectPath} could not be compiled: {SummarizeFailure(output)}");
        }
    }

    private static (int ExitCode, string Output) RunDotnet(IReadOnlyList<string> arguments)
    {
        var startInfo = new ProcessStartInfo(DotnetHost.GetExecutablePath())
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };

        foreach (var argument in arguments)
        {
            startInfo.ArgumentList.Add(argument);
        }

        using var process = Process.Start(startInfo) ?? throw new InvalidOperationException("dotnet could not be started");
        var standardError = process.StandardError.ReadToEndAsync();
        var standardOutput = process.StandardOutput.ReadToEnd();

        if (!process.WaitForExit(BuildTimeout))
        {
            process.Kill(entireProcessTree: true);

            return (-1, "build timed out");
        }

        return (process.ExitCode, standardOutput + standardError.Result);
    }

    private static ProjectBuild ReadBuildResult(string projectPath, string resultPath)
    {
        using var document = JsonDocument.Parse(File.ReadAllText(resultPath));
        var properties = document.RootElement.GetProperty("Properties");
        var compilerArguments = ReadCompilerArguments(document.RootElement);

        return new ProjectBuild(
            projectPath,
            properties.GetProperty("MSBuildProjectDirectory").GetString() ?? string.Empty,
            properties.GetProperty("RoslynTargetsPath").GetString() ?? string.Empty,
            compilerArguments);
    }

    private static List<string> ReadCompilerArguments(JsonElement root)
    {
        if (!root.TryGetProperty("Items", out var items) || !items.TryGetProperty("CscCommandLineArgs", out var compilerItems))
        {
            return [];
        }

        return compilerItems
            .EnumerateArray()
            .Select(item => item.GetProperty("Identity").GetString() ?? string.Empty)
            .ToList();
    }

    private static string SummarizeFailure(string output)
    {
        var errorLines = output
            .Split('\n')
            .Where(line => line.Contains("error", StringComparison.OrdinalIgnoreCase))
            .Select(line => line.Trim())
            .Distinct()
            .Take(10);
        var summary = string.Join("\n", errorLines);

        if (summary.Length == 0)
        {
            summary = output.Trim();
        }

        return summary.Length > FailureSummaryLength ? summary[..FailureSummaryLength] : summary;
    }
}
