namespace Shop.Integrations.Reports;

public static class ReportIndexRegistrations
{
    public static ServiceRegistry Configure<TOptions>(this ServiceRegistry registry, Configuration section) => registry;

    public static ServiceRegistry AddReportIndex(this ServiceRegistry registry, Configuration configuration) =>
        registry.Configure<ReportIndexOptions>(configuration.GetSection(ReportIndexOptions.SectionName));
}
