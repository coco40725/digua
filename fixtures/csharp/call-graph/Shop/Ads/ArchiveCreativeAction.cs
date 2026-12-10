namespace Shop.Ads;

public sealed class ArchiveCreativeAction : CreativeAction
{
    public ArchiveCreativeAction()
        : base("DELETE FROM ads.creative_archive")
    {
    }
}
