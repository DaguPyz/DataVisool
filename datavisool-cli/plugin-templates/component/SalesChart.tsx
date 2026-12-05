export default function SalesChart() {
    return <img className="sales-chart" alt="销售条形图" src={new URL('./bars.svg', import.meta.url).href}/>;
}
