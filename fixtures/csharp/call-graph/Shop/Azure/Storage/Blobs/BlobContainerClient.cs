namespace Azure.Storage.Blobs;

public class BlobContainerClient
{
    public virtual Task UploadBlobAsync(string blobName, Stream content) => Task.CompletedTask;
}
