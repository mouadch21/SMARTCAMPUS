package com.example.demo.dto;

import java.util.List;

public record RoomRequest(String name, Integer capacity, List<String> equipment) {
}
