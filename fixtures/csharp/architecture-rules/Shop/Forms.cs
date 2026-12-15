namespace Shop.Engine
{
    public sealed class FormEngine
    {
        public string Describe() => "engine";
    }
}

namespace Shop.Forms.Orders
{
    public sealed class OrderForm(Shop.Engine.FormEngine engine)
    {
        public string Render() => engine.Describe();
    }
}

namespace Shop.Forms.Returns
{
    public sealed class ReturnForm(Shop.Engine.FormEngine engine)
    {
        public string Render() => engine.Describe();
    }
}

namespace Shop.Postback
{
    public sealed class MesPostback(Shop.Forms.Orders.OrderForm form)
    {
        public string Send() => form.Render();
    }
}

namespace Shop.Reports
{
    public sealed class ReportEngine(Shop.Engine.FormEngine engine)
    {
        public string Build() => engine.Describe();
    }
}
