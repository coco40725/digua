namespace System.Net.Http;

public interface IHttpClientFactory
{
    HttpClient CreateClient(string name);
}
