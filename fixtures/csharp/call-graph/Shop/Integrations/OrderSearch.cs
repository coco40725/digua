using Elastic.Clients.Elasticsearch;
using Nest;
using OpenSearch.Client;
using Shop.Orders;

namespace Shop.Integrations;

public sealed class OrderSearch(SearchConnection connection, IElasticClient legacy, IOpenSearchClient openSearch, OrderSearchEngine engine)
{
    private const string OrdersIndex = "shop-orders";

    private ElasticsearchClient Client => connection.Client;

    public Task<object> FindAsync(string term) => Client.SearchAsync<Order>(search => search.Index(OrdersIndex).QueryString(term));

    public Task<object> SaveAsync(Order order) => Client.IndexAsync(order, index => index.Index("shop-orders"));

    public Task<object> FindByRequestAsync() => connection.Client.SearchAsync<Order>(new SearchRequest("shop-orders"));

    public Task<object> FindInAsync(string index) => Client.SearchAsync<Order>(new SearchRequest(index));

    public Task<object> RefreshAsync() => Client.Indices.RefreshAsync(Indices.Parse("shop-orders"));

    public Task<string> SendRawAsync(string path) => connection.Client.Transport.RequestAsync<string>("POST", path, null);

    public Task<object> FindLegacyAsync(string term) => legacy.SearchAsync<Order>(search => search.QueryString(term));

    public Task<object> FindOpenAsync() => openSearch.SearchAsync<Order>();

    public Task<string> FindLocalAsync(string term) => engine.SearchAsync(term);
}
