namespace Shop.Integrations;

public static class HttpClientRegistrations
{
    public static ServiceRegistry AddHttpClient<TClient>(this ServiceRegistry registry, Action<HttpClient> configure) => registry;

    public static ServiceRegistry AddHttpClient(this ServiceRegistry registry, string name, Action<HttpClient> configure) => registry;
}
