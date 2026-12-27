package com.example.drmayday.features.requestlog.web;

import com.example.drmayday.features.requestlog.RequestLogAttributes;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerExceptionResolver;
import org.springframework.web.servlet.ModelAndView;

/**
 * Notes the exception a controller threw before GlobalExceptionHandler turns it into a response,
 * so the request log can show the real error. It never handles the exception itself.
 */
@Component
public class RequestLogExceptionRecorder implements HandlerExceptionResolver, Ordered {

    @Override
    public ModelAndView resolveException(HttpServletRequest request, HttpServletResponse response,
                                         Object handler, Exception ex) {
        request.setAttribute(RequestLogAttributes.EXCEPTION, ex);
        return null;
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }
}
