export function activate(context) {
    // Fixed sample data keeps the plugin lifecycle test independent of a weather provider.
    context.provide('acme.weatherQuery', {forecast: city => city + ' 22°C'});
}
