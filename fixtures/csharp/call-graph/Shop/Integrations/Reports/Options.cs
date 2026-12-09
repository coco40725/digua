namespace Shop.Integrations.Reports;

public sealed class Options<TOptions>(TOptions value)
{
    public TOptions Value { get; } = value;
}
