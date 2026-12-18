package in.sketchsync;

import java.net.URI;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.boot.web.embedded.tomcat.TomcatContextCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.server.standard.ServletServerContainerFactoryBean;
import org.springframework.web.socket.server.support.HttpSessionHandshakeInterceptor;

@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
@EnableWebSocket
@EnableScheduling
public class SketchSync {
  private final String frontendOrigin;

  public SketchSync(@Value("${FRONTEND_ORIGIN:}") String origin) {
    frontendOrigin = origin.strip().replaceFirst("/$", "");
    if (frontendOrigin.isEmpty()) return;
    URI url = URI.create(frontendOrigin);
    if (url.getHost() == null
        || !List.of("http", "https").contains(url.getScheme())
        || url.getUserInfo() != null
        || !url.getPath().isEmpty()
        || url.getQuery() != null
        || url.getFragment() != null) {
      throw new IllegalArgumentException("FRONTEND_ORIGIN must be one HTTP or HTTPS origin.");
    }
  }

  public static void main(String[] args) {
    SpringApplication.run(SketchSync.class, args);
  }

  // Keep the session scoped to the top-level site for split HTTPS deployments.
  @Bean
  TomcatContextCustomizer sessionCookies(
      @Value("${server.servlet.session.cookie.secure}") boolean secure,
      @Value("${server.servlet.session.cookie.same-site}") String sameSite) {
    return context -> {
      if (!frontendOrigin.isEmpty() && secure && "none".equalsIgnoreCase(sameSite)) {
        context.setUsePartitioned(true);
      }
    };
  }

  @Bean
  SecurityFilterChain security(HttpSecurity http) throws Exception {
    if (!frontendOrigin.isEmpty()) {
      var config = new CorsConfiguration();
      config.setAllowedOrigins(List.of(frontendOrigin));
      config.setAllowedMethods(List.of("GET", "POST", "DELETE"));
      config.setAllowedHeaders(List.of("Content-Type", "X-CSRF-TOKEN"));
      config.setAllowCredentials(true);
      var source = new UrlBasedCorsConfigurationSource();
      source.registerCorsConfiguration("/api/**", config);
      http.cors(cors -> cors.configurationSource(source));
    }
    return http.authorizeHttpRequests(
            a ->
                a.requestMatchers("/api/session", "/api/signup", "/api/login")
                    .permitAll()
                    .requestMatchers("/api/**", "/live/**")
                    .authenticated()
                    .anyRequest()
                    .permitAll())
        .exceptionHandling(e -> e.authenticationEntryPoint((r, s, x) -> s.sendError(401)))
        .logout(l -> l.logoutUrl("/api/logout").logoutSuccessHandler((r, s, a) -> s.setStatus(204)))
        .requestCache(c -> c.disable())
        .build();
  }

  @Bean
  WebSocketConfigurer sockets(Live live) {
    return registry -> {
      var socket = registry.addHandler(live, "/live/*/*")
          .addInterceptors(new HttpSessionHandshakeInterceptor());
      if (!frontendOrigin.isEmpty()) socket.setAllowedOrigins(frontendOrigin);
    };
  }

  @Bean
  ServletServerContainerFactoryBean socketLimits() {
    var container = new ServletServerContainerFactoryBean();
    container.setMaxTextMessageBufferSize(5_000_000);
    return container;
  }
}
