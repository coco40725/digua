namespace Shop.Time;

public sealed class ClockSettings
{
    private int offsetMinutes;

    public string Label { get; set; } = string.Empty;

    public int OffsetMinutes
    {
        get => offsetMinutes;
        set => offsetMinutes = Math.Clamp(value, -720, 840);
    }
}
