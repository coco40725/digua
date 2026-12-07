namespace Google.Cloud.Storage.V1;

public abstract class StorageClient
{
    public virtual Task<object> UploadObjectAsync(string bucket, string objectName, string? contentType, Stream source) => Task.FromResult(new object());
}
