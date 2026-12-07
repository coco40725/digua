using Elastic.Clients.Elasticsearch.IndexManagement;
using Elastic.Transport;

namespace Elastic.Clients.Elasticsearch;

public class ElasticsearchClient
{
    public virtual IndicesNamespacedClient Indices { get; } = new();

    public virtual ITransport Transport { get; } = null!;

    public virtual Task<object> SearchAsync<TDocument>(Action<SearchRequestDescriptor<TDocument>> configureRequest) => Task.FromResult(new object());

    public virtual Task<object> SearchAsync<TDocument>(SearchRequest request) => Task.FromResult(new object());

    public virtual Task<object> IndexAsync<TDocument>(TDocument document, Action<IndexRequestDescriptor<TDocument>> configureRequest) => Task.FromResult(new object());
}
