/* Licensed under the DataVisool License. See the LICENSE file distributed with this software. */
package com.zsq.datavisoolsetup;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.web.servlet.ServletWebServerFactoryAutoConfiguration;
import org.springframework.boot.web.servlet.ServletRegistrationBean;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.SimpleCommandLinePropertySource;
import org.springframework.web.context.support.StandardServletEnvironment;

import java.util.Map;

/** Only the embedded web server and setup servlet are needed before a database is configured. */
@Import(ServletWebServerFactoryAutoConfiguration.class)
final class SetupWebServer {
    static ServletWebServerApplicationContext start(SetupBootstrap bootstrap, String[] args, Map<String, Object> overrides) {
        var environment = new StandardServletEnvironment();
        environment.getPropertySources().addFirst(new SimpleCommandLinePropertySource(args));
        environment.getPropertySources().addFirst(new MapPropertySource("setupListener", overrides));
        var application = new SpringApplication(SetupWebServer.class);
        application.setMainApplicationClass(SetupWebServer.class);
        application.setAddCommandLineProperties(false);
        application.setEnvironment(environment);
        application.addInitializers(context -> ((GenericApplicationContext) context).registerBean(
                "setupServletRegistration", ServletRegistrationBean.class,
                () -> new ServletRegistrationBean<>(new SetupServlet(bootstrap), "/")));
        return (ServletWebServerApplicationContext) application.run(args);
    }
}
