using System.Diagnostics;
using System.Text.Json;

namespace Digua.Extractor.CSharp.Reader;

/// <summary>跑專案自己的 dotnet build 但不實際編譯，取回它的 csc 參數；repo 內的分析器專案另外真的編譯。</summary>
public static class BuildReplay
{
    private const int FailureSummaryLength = 3000;
    private static readonly TimeSpan BuildTimeout = TimeSpan.FromMinutes(15);
    private static readonly TimeSpan OutputDrainTimeout = TimeSpan.FromSeconds(30);
    private static readonly string[] InheritedSdkVariables = ["MSBuildExtensionsPath", "MSBuildSDKsPath", "MSBUILD_EXE_PATH", "MSBuildLoadMicrosoftTargetsReadOnly", "DOTNET_HOST_PATH"];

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
        var output = new System.Text.StringBuilder();

        using var process = new Process { StartInfo = CreateStartInfo(arguments), EnableRaisingEvents = true };
        using var exited = new ManualResetEventSlim();
        using var outputClosed = new CountdownEvent(2);

        process.Exited += (_, _) => exited.Set();
        process.OutputDataReceived += (_, line) => AppendLine(output, line.Data, outputClosed);
        process.ErrorDataReceived += (_, line) => AppendLine(output, line.Data, outputClosed);

        if (!process.Start())
        {
            throw new InvalidOperationException("dotnet could not be started");
        }

        process.BeginOutputReadLine();
        process.BeginErrorReadLine();

        if (!exited.Wait(BuildTimeout))
        {
            process.Kill(entireProcessTree: true);

            return (-1, "build timed out");
        }

        outputClosed.Wait(OutputDrainTimeout);

        return (process.ExitCode, ReadOutput(output));
    }

    private static ProcessStartInfo CreateStartInfo(IReadOnlyList<string> arguments)
    {
        var startInfo = new ProcessStartInfo(DotnetHost.GetExecutablePath())
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };

        foreach (var variable in InheritedSdkVariables)
        {
            startInfo.Environment.Remove(variable);
        }

        startInfo.Environment["MSBUILDDISABLENODEREUSE"] = "1";
        startInfo.Environment["DOTNET_CLI_USE_MSBUILD_SERVER"] = "0";

        foreach (var argument in arguments)
        {
            startInfo.ArgumentList.Add(argument);
        }

        return startInfo;
    }

    private static void AppendLine(System.Text.StringBuilder output, string? line, CountdownEvent outputClosed)
    {
        if (line is null)
        {
            outputClosed.Signal();

            return;
        }

        lock (output)
        {
            output.AppendLine(line);
        }
    }

    private static string ReadOutput(System.Text.StringBuilder output)
    {
        lock (output)
        {
            return output.ToString();
        }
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
