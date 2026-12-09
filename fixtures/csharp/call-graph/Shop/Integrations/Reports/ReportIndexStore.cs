using Elastic.Clients.Elasticsearch;

namespace Shop.Integrations.Reports;

public sealed class ReportIndexStore(SearchConnection connection, Options<ReportIndexOptions> options)
{
    private ReportIndexOptions Settings => options.Value;

    public Task<string> SearchAliasAsync(IReportIndex index, string body) => SendJsonAsync("POST", $"/{Settings.GetAlias(index)}/_search", body);

    public Task<object> RefreshVersionsAsync(IReportIndex index)
    {
        var prefix = Settings.GetPrefix(index);

        return connection.Client.Indices.RefreshAsync(Indices.Parse($"{prefix}*"));
    }

    public Task<object> RefreshOrdersAsync() => RefreshAsync("orders-live");

    private Task<object> RefreshAsync(string target) => connection.Client.Indices.RefreshAsync(Indices.Parse(target));

    private Task<string> SendJsonAsync(string method, string path, string body) => connection.Client.Transport.RequestAsync<string>(method, path, body);
}
