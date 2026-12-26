/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.StandardEnvironment;

import java.sql.DriverManager;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;

class SetupDatabaseTest {
    @Test
    void sqlServerPropertiesCannotBeAddedThroughTheDatabaseName() throws Exception {
        String name = "报告};encrypt=false;trustServerCertificate=true";
        var settings = new SetupDatabase("sqlserver", "db.local", 1433, name, "sa", "pass", false)
                .resolve(new StandardEnvironment());
        String url = settings.url();
        Properties parsed = new Properties();
        for (var info : DriverManager.getDriver(url).getPropertyInfo(url, new Properties())) {
            if (info.value != null) parsed.setProperty(info.name, info.value);
        }
        assertEquals(name, parsed.getProperty("databaseName"));
        assertTrue("true".equalsIgnoreCase(parsed.getProperty("encrypt")));
        assertTrue("false".equalsIgnoreCase(parsed.getProperty("trustServerCertificate")));
        assertFalse(url.contains("pass"));
    }

    @Test
    void certificateVerificationDefaultsToOnAndOldRequestsStillWork() throws Exception {
        String request = """
                {"type":"sqlserver","host":"localhost","port":1433,"database":"a/b","username":"admin"}
                """;
        for (String type : new String[]{"sqlserver", "mysql", "postgresql"}) {
            var db = new ObjectMapper().readValue(request.replace("sqlserver", type), SetupDatabase.class);
            String url = db.resolve(new StandardEnvironment()).url();
            if ("sqlserver".equals(type)) {
                assertEquals("jdbc:sqlserver://localhost:1433;databaseName={a/b};encrypt=true;trustServerCertificate=false", url);
            } else {
                assertTrue(url.startsWith("jdbc:" + type + "://localhost:1433/a%2fb"));
            }
        }
    }
}
