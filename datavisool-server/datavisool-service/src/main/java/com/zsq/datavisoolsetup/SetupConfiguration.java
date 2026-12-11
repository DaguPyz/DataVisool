/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.origin.Origin;
import org.springframework.boot.origin.OriginLookup;
import org.springframework.boot.origin.TextResourceOrigin;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.io.FileSystemResource;
import org.yaml.snakeyaml.DumperOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.nodes.MappingNode;
import org.yaml.snakeyaml.nodes.Node;
import org.yaml.snakeyaml.nodes.ScalarNode;

import java.io.IOException;
import java.io.StringReader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.AclEntry;
import java.nio.file.attribute.AclEntryPermission;
import java.nio.file.attribute.AclEntryType;
import java.nio.file.attribute.AclFileAttributeView;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;

final class SetupConfiguration {
    static final String ENABLED = "datavisool.setup.enabled";
    private final Path file;
    private final String original;
    private final int templateLine;

    private SetupConfiguration(Path file, String original, int templateLine) {
        this.file = file;
        this.original = original;
        this.templateLine = templateLine;
    }

    static SetupConfiguration find(ConfigurableEnvironment environment) throws IOException {
        // Only a template that explicitly opts in can open the setup endpoints.
        TextResourceOrigin origin = templateOrigin(environment);
        if (origin == null) return null;
        Path file = origin.getResource().getFile().toPath().toAbsolutePath().normalize();
        if (!"application.yml".equals(file.getFileName().toString())) return null;

        for (String field : List.of("url", "username", "password")) {
            Property druid = property(environment, SetupDatabase.DRUID + field);
            Property standard = property(environment, "spring.datasource." + field);
            if (!"".equals(druid.value()) || standard.value() != null
                    || !(druid.origin() instanceof TextResourceOrigin entry)
                    || !entry.getResource().equals(origin.getResource())) {
                return null;
            }
        }
        if (Files.isSymbolicLink(file)) throw new IOException("The setup template is a symbolic link.");
        return new SetupConfiguration(file, Files.readString(file), origin.getLocation().getLine());
    }

    static String configuredPassword(ConfigurableEnvironment environment) {
        TextResourceOrigin origin = templateOrigin(environment);
        Property password = property(environment, SetupDatabase.DRUID + "password");
        return origin != null && password.origin() instanceof TextResourceOrigin entry
                && entry.getResource().equals(origin.getResource()) ? password.value() : null;
    }

    private static TextResourceOrigin templateOrigin(ConfigurableEnvironment environment) {
        Property marker = property(environment, ENABLED);
        if ("true".equals(marker.value()) && marker.origin() instanceof TextResourceOrigin origin
                && origin.getResource().isFile()
                && "application.yml".equals(origin.getResource().getFilename())) return origin;
        return null;
    }

    private static Property property(ConfigurableEnvironment environment, String name) {
        for (var source : environment.getPropertySources()) {
            if ("configurationProperties".equals(source.getName())) continue;
            Object value = source.getProperty(name);
            if (value != null) return new Property(value.toString(), OriginLookup.getOrigin(source, name));
        }
        return new Property(null, null);
    }

    private record Property(String value, Origin origin) {}

    PendingWrite prepare(Map<String, String> credentials) throws IOException {
        verifyUnchanged();
        var source = new Yaml().composeAll(new StringReader(original));
        Node document = null;
        for (Node candidate : source) {
            if (candidate.getStartMark().getLine() <= templateLine && candidate.getEndMark().getLine() >= templateLine) {
                document = candidate;
                break;
            }
        }
        List<Replacement> updates = new ArrayList<>();
        var options = new DumperOptions();
        options.setDefaultScalarStyle(DumperOptions.ScalarStyle.DOUBLE_QUOTED);
        options.setSplitLines(false);
        Yaml scalarWriter = new Yaml(options);
        for (var entry : credentials.entrySet()) {
            Node value = document;
            for (String key : entry.getKey().split("\\.")) {
                value = child(value, key);
            }
            if (!(value instanceof ScalarNode scalar) || scalar.getAnchor() != null) {
                throw new IOException("Invalid setup template property: " + entry.getKey());
            }
            int start = original.offsetByCodePoints(0, scalar.getStartMark().getIndex());
            int end = original.offsetByCodePoints(0, scalar.getEndMark().getIndex());
            String rendered = scalarWriter.dump(entry.getValue()).stripTrailing();
            if (start > 0 && original.charAt(start - 1) == ':') rendered = " " + rendered;
            updates.add(new Replacement(start, end, rendered));
        }
        updates.sort(Comparator.comparingInt(Replacement::start).reversed());
        StringBuilder contents = new StringBuilder(original);
        updates.forEach(update -> contents.replace(update.start(), update.end(), update.value()));

        Path temp = privateFile();
        try {
            Files.writeString(temp, contents);
            var documents = new YamlPropertySourceLoader().load("setup", new FileSystemResource(temp));
            if (documents.stream().noneMatch(doc -> credentials.entrySet().stream().allMatch(
                    entry -> entry.getValue().equals(doc.getProperty(entry.getKey()))))) {
                throw new IOException("Saved database values failed validation.");
            }
            return new PendingWrite(temp);
        } catch (IOException | RuntimeException error) {
            Files.deleteIfExists(temp);
            throw error;
        }
    }

    private static Node child(Node parent, String name) {
        if (parent instanceof MappingNode mapping) {
            for (var tuple : mapping.getValue()) {
                if (tuple.getKeyNode() instanceof ScalarNode key && name.equals(key.getValue())) {
                    return tuple.getValueNode();
                }
            }
        }
        return null;
    }

    private record Replacement(int start, int end, String value) {}

    private Path privateFile() throws IOException {
        if (Files.getFileStore(file.getParent()).supportsFileAttributeView("posix")) {
            return Files.createTempFile(file.getParent(), ".application-", ".tmp",
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
        }
        Path temp = Files.createTempFile(file.getParent(), ".application-", ".tmp");
        try {
            var permissions = Files.getFileAttributeView(temp, AclFileAttributeView.class);
            if (permissions == null) throw new IOException("Cannot restrict access to application.yml.");
            permissions.setAcl(List.of(AclEntry.newBuilder().setType(AclEntryType.ALLOW)
                    .setPrincipal(permissions.getOwner()).setPermissions(EnumSet.allOf(AclEntryPermission.class)).build()));
            return temp;
        } catch (IOException | RuntimeException error) {
            Files.deleteIfExists(temp);
            throw error;
        }
    }

    private void verifyUnchanged() throws IOException {
        if (Files.isSymbolicLink(file) || !original.equals(Files.readString(file))) {
            throw new IOException("The deployment configuration changed while setup was running.");
        }
    }

    final class PendingWrite implements AutoCloseable {
        private final Path temp;

        private PendingWrite(Path temp) {
            this.temp = temp;
        }

        void commit() throws IOException {
            verifyUnchanged();
            Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        }

        @Override
        public void close() throws IOException {
            Files.deleteIfExists(temp);
        }
    }
}
