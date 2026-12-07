namespace Elastic.Clients.Elasticsearch.IndexManagement;

public class IndicesNamespacedClient : NamespacedClientProxy
{
    public virtual Task<object> RefreshAsync(Indices indices) => Task.FromResult(new object());
}
