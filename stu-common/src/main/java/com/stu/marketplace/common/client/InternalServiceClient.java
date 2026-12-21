package com.stu.marketplace.common.client;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestTemplate;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.*;
import java.util.logging.Logger;

/**
 * Lightweight HTTP client for strict inter-microservice communication (ports 8081-8086).
 * Uses Java 21 HttpClient via JdkClientHttpRequestFactory so PATCH is natively supported.
 */
public class InternalServiceClient {

    private static final Logger log = Logger.getLogger(InternalServiceClient.class.getName());
    public static final String INTERNAL_KEY_HEADER = "X-Internal-Service-Key";

    private final RestTemplate restTemplate;
    private final String internalServiceKey;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public InternalServiceClient(String internalServiceKey) {
        this.internalServiceKey = internalServiceKey;
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.restTemplate = new RestTemplate(factory);
    }

    private HttpHeaders createHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set(INTERNAL_KEY_HEADER, internalServiceKey);
        return headers;
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> getMap(String url) {
        try {
            HttpEntity<Void> entity = new HttpEntity<>(createHeaders());
            ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                    url, HttpMethod.GET, entity, new ParameterizedTypeReference<>() {});
            Map<String, Object> body = resp.getBody();
            if (body != null && body.containsKey("data") && body.get("data") instanceof Map) {
                return (Map<String, Object>) body.get("data");
            }
            return body != null ? body : Collections.emptyMap();
        } catch (Exception ex) {
            log.warning("Internal GET map failed [" + url + "]: " + ex.getMessage());
            return Collections.emptyMap();
        }
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> getList(String url) {
        try {
            HttpEntity<Void> entity = new HttpEntity<>(createHeaders());
            ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                    url, HttpMethod.GET, entity, new ParameterizedTypeReference<>() {});
            Map<String, Object> body = resp.getBody();
            if (body != null && body.get("data") instanceof List<?> list) {
                List<Map<String, Object>> result = new ArrayList<>();
                for (Object item : list) {
                    if (item instanceof Map<?, ?> m) {
                        result.add((Map<String, Object>) m);
                    }
                }
                return result;
            }
            return Collections.emptyList();
        } catch (Exception ex) {
            log.warning("Internal GET list failed [" + url + "]: " + ex.getMessage());
            return Collections.emptyList();
        }
    }

    @SuppressWarnings("unchecked")
    public List<Long> getLongList(String url) {
        try {
            HttpEntity<Void> entity = new HttpEntity<>(createHeaders());
            ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                    url, HttpMethod.GET, entity, new ParameterizedTypeReference<>() {});
            Map<String, Object> body = resp.getBody();
            if (body != null && body.get("data") instanceof List<?> list) {
                List<Long> ids = new ArrayList<>();
                for (Object item : list) {
                    if (item instanceof Number n) {
                        ids.add(n.longValue());
                    } else if (item != null) {
                        ids.add(Long.parseLong(item.toString()));
                    }
                }
                return ids;
            }
            return Collections.emptyList();
        } catch (Exception ex) {
            log.warning("Internal GET long list failed [" + url + "]: " + ex.getMessage());
            return Collections.emptyList();
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> post(String url, Object payload) {
        try {
            HttpEntity<Object> entity = new HttpEntity<>(payload, createHeaders());
            ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                    url, HttpMethod.POST, entity, new ParameterizedTypeReference<>() {});
            Map<String, Object> body = resp.getBody();
            if (body != null && body.containsKey("data") && body.get("data") instanceof Map) {
                return (Map<String, Object>) body.get("data");
            }
            return body != null ? body : Collections.emptyMap();
        } catch (Exception ex) {
            log.warning("Internal POST failed [" + url + "]: " + ex.getMessage());
            return Collections.emptyMap();
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> patch(String url, Object payload) {
        try {
            HttpEntity<Object> entity = new HttpEntity<>(payload, createHeaders());
            ResponseEntity<Map<String, Object>> resp = restTemplate.exchange(
                    url, HttpMethod.PATCH, entity, new ParameterizedTypeReference<>() {});
            Map<String, Object> body = resp.getBody();
            if (body != null && body.containsKey("data") && body.get("data") instanceof Map) {
                return (Map<String, Object>) body.get("data");
            }
            return body != null ? body : Collections.emptyMap();
        } catch (Exception ex) {
            log.warning("Internal PATCH failed [" + url + "]: " + ex.getMessage());
            return Collections.emptyMap();
        }
    }

    public static Long toLong(Object value) {
        if (value == null) return null;
        if (value instanceof Number n) return n.longValue();
        try {
            return Long.parseLong(value.toString().trim());
        } catch (Exception e) {
            return null;
        }
    }

    public static String toStr(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    public static String joinIds(Collection<Long> ids) {
        if (ids == null || ids.isEmpty()) return "";
        StringBuilder sb = new StringBuilder();
        for (Long id : ids) {
            if (id != null) {
                if (!sb.isEmpty()) sb.append(',');
                sb.append(id);
            }
        }
        return sb.toString();
    }
}
