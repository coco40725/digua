namespace Elastic.Transport;

public interface ITransport
{
    Task<TResponse> RequestAsync<TResponse>(string method, string path, string? postData)
        where TResponse : class;
}
