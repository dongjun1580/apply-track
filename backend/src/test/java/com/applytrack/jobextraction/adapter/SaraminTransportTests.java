package com.applytrack.jobextraction.adapter;
import com.applytrack.jobextraction.domain.SaraminPostingUrl;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import java.net.*;
import java.nio.charset.StandardCharsets;
import static org.assertj.core.api.Assertions.*;
class SaraminTransportTests {
    @Test void sendsValidatedIdAndAcceptAndHandlesQuotaWithoutLeakingSecret() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/",exchange->{
            assertThat(exchange.getRequestHeaders().getFirst("Accept")).isEqualTo("application/json");    assertThat(exchange.getRequestURI().getRawQuery()).contains("id=123");    byte[] body="{\"code\":4}".getBytes(StandardCharsets.UTF_8);    exchange.sendResponseHeaders(200,body.length);exchange.getResponseBody().write(body);exchange.close();
        }
        );
        server.start();
        try {
            var client=new SaraminClient("secret",URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"));
            assertThatThrownBy(()->client.lookup(new SaraminPostingUrl("123"))).hasMessage("PROVIDER_RATE_LIMITED");
        }
        finally {
            server.stop(0);
        }
    }
    @Test void redirectIsNotFollowed() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/",exchange->{
            exchange.getResponseHeaders().add("Location","http://127.0.0.1:1/private");exchange.sendResponseHeaders(302,-1);exchange.close();
        }
        );
        server.start();
        try {
            var client=new SaraminClient("secret",URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"));
            assertThatThrownBy(()->client.lookup(new SaraminPostingUrl("123"))).hasMessage("PROVIDER_UNAVAILABLE");
        }
        finally {
            server.stop(0);
        }
    }
    @Test void boundsOversizedResponse() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/",exchange->{
            byte[] body=new byte[1048577];
            exchange.sendResponseHeaders(200,body.length);
            try { exchange.getResponseBody().write(body); } finally { exchange.close(); }
        });
        server.start();
        try {
            var client=new SaraminClient("secret",URI.create("http://127.0.0.1:"+server.getAddress().getPort()+"/"));
            assertThatThrownBy(()->client.lookup(new SaraminPostingUrl("123"))).hasMessage("PROVIDER_UNAVAILABLE");
        } finally { server.stop(0); }
    }
}
