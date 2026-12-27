package com.example.drmayday.features.requestlog;

/** Request attributes other components set so the request log can record them. */
public final class RequestLogAttributes {

    /** Account id of the authenticated caller (Long), set by the JWT filter. */
    public static final String USER_ID = RequestLogAttributes.class.getName() + ".USER_ID";
    /** Role claim of the authenticated caller (String), set by the JWT filter. */
    public static final String ROLE = RequestLogAttributes.class.getName() + ".ROLE";
    /** Exception a handler threw (Throwable), set before the exception handlers turn it into a response. */
    public static final String EXCEPTION = RequestLogAttributes.class.getName() + ".EXCEPTION";

    private RequestLogAttributes() {
    }
}
