using Elastic.Clients.Elasticsearch;

namespace Shop.Integrations;

public sealed class SearchConnection
{
    public ElasticsearchClient Client { get; } = new();
}
