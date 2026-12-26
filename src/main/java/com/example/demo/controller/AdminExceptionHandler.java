package com.example.demo.controller;

import com.example.demo.service.AdminException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Traduit les erreurs d'administration en reponses HTTP lisibles. */
@RestControllerAdvice(assignableTypes = AdminController.class)
public class AdminExceptionHandler {

    @ExceptionHandler(AdminException.class)
    public ResponseEntity<String> handle(AdminException exception) {
        return ResponseEntity.status(exception.getStatus()).body(exception.getMessage());
    }
}
