namespace Digua.Extractor.CSharp.Reader;

/// <summary>執行這個 extractor 的 dotnet 執行檔，被分析的專案也用它 build。</summary>
public static class DotnetHost
{
    public static string GetExecutablePath()
    {
        var processPath = Environment.ProcessPath;

        if (processPath is not null && Path.GetFileNameWithoutExtension(processPath) == "dotnet")
        {
            return processPath;
        }

        return "dotnet";
    }
}
