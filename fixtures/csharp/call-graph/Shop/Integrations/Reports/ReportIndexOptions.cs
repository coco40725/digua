namespace Shop.Integrations.Reports;

public sealed class ReportIndexOptions
{
    public const string SectionName = "Reports:Search";

    public string Alias { get; set; } = "reports";

    public string? IndexPrefix { get; set; }

    public string EffectivePrefix => string.IsNullOrEmpty(IndexPrefix) ? $"{Alias}-v" : IndexPrefix;

    public string GetAlias(IReportIndex index)
    {
        ArgumentNullException.ThrowIfNull(index);

        return Alias + index.AliasSuffix;
    }

    public string GetPrefix(IReportIndex index) => index.AliasSuffix.Length == 0 ? EffectivePrefix : $"{GetAlias(index)}-v";
}
