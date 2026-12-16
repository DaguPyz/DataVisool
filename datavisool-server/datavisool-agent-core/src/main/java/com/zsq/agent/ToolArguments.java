// JSON Schema subset used by the extension registry. Business resource checks belong to the handler.
package com.zsq.agent;

import java.util.*;

public final class ToolArguments {
    private ToolArguments() {}

    public static void validate(Map<?,?> schema, Object input) { validate(schema, input, "arguments", 0); }

    private static void validate(Map<?,?> schema, Object input, String path, int depth) {
        if (depth > 24) throw new IllegalArgumentException(path + " nesting limit");
        boolean valid = switch (String.valueOf(schema.get("type"))) {
            case "object" -> input instanceof Map;
            case "array" -> input instanceof List;
            case "boolean" -> input instanceof Boolean;
            case "string" -> input instanceof String;
            case "number" -> input instanceof Number;
            case "integer" -> input instanceof Number n && n.longValue() == n.doubleValue();
            case "null" -> input == null || !schema.containsKey("type");
            default -> false;
        };
        if (!valid || schema.get("enum") instanceof List<?> allowed && !allowed.contains(input))
            throw new IllegalArgumentException(path + " invalid value");
        if (input instanceof Map<?,?> object) {
            if (schema.get("required") instanceof List<?> required && !object.keySet().containsAll(required))
                throw new IllegalArgumentException(path + " missing required property " + required);
            var properties = schema.get("properties") instanceof Map<?,?> fields ? fields : Map.of();
            object.forEach((key,value) -> {
                if (properties.get(key) instanceof Map<?,?> child) validate(child, value, path + "." + key, depth+1);
                else if (Boolean.FALSE.equals(schema.get("additionalProperties")))
                    throw new IllegalArgumentException(path + " unexpected property " + key);
            });
        }
        if (input instanceof List<?> list) {
            range(schema, list.size(), "minItems", "maxItems", path);
            if (schema.get("items") instanceof Map<?,?> type)
                for (int i=0; i<list.size(); i++) validate(type, list.get(i), path+"["+i+"]", depth+1);
        }
        if (input instanceof String s) range(schema, s.length(), "minLength", "maxLength", path);
        if (input instanceof Number n) range(schema, n.doubleValue(), "minimum", "maximum", path);
    }
    private static void range(Map<?,?> schema, double value, String min, String max, String path) {
        if (schema.get(min) instanceof Number lower && value < lower.doubleValue()
                || schema.get(max) instanceof Number upper && value > upper.doubleValue())
            throw new IllegalArgumentException(path + " out of range");
    }
}
