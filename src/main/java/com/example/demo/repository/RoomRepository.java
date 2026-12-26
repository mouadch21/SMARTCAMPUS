package com.example.demo.repository;

import com.example.demo.entity.Room;
import java.sql.PreparedStatement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class RoomRepository {

    private static final RowMapper<Room> ROOM_MAPPER = (resultSet, rowNumber) -> new Room(
            resultSet.getLong("id"),
            resultSet.getString("name"),
            resultSet.getInt("capacity")
    );

    private final JdbcTemplate jdbcTemplate;

    public RoomRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<Room> findAll() {
        List<Room> rooms = jdbcTemplate.query(
                "SELECT id, name, capacity FROM rooms ORDER BY name",
                ROOM_MAPPER
        );
        attachEquipment(rooms);
        return rooms;
    }

    public Optional<Room> findById(Long id) {
        List<Room> rooms = jdbcTemplate.query(
                "SELECT id, name, capacity FROM rooms WHERE id = ?",
                ROOM_MAPPER,
                id
        );
        attachEquipment(rooms);
        return rooms.stream().findFirst();
    }

    public boolean existsByNameIgnoreCase(String name) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM rooms WHERE LOWER(name) = LOWER(?)",
                Integer.class,
                name
        );
        return count != null && count > 0;
    }

    public boolean existsByNameIgnoreCaseExcluding(String name, Long excludedId) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM rooms WHERE LOWER(name) = LOWER(?) AND id <> ?",
                Integer.class,
                name,
                excludedId
        );
        return count != null && count > 0;
    }

    public Room insert(String name, int capacity, List<String> equipment) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(
                    "INSERT INTO rooms (name, capacity) VALUES (?, ?)",
                    new String[]{"id"}
            );
            statement.setString(1, name);
            statement.setInt(2, capacity);
            return statement;
        }, keyHolder);

        Number key = keyHolder.getKey();
        if (key == null) {
            throw new IllegalStateException("Identifiant de salle non généré.");
        }
        Long roomId = key.longValue();
        replaceEquipment(roomId, equipment);
        return findById(roomId)
                .orElseThrow(() -> new IllegalStateException("Salle créée introuvable."));
    }

    public void update(Long roomId, String name, int capacity, List<String> equipment) {
        jdbcTemplate.update(
                "UPDATE rooms SET name = ?, capacity = ? WHERE id = ?",
                name,
                capacity,
                roomId
        );
        replaceEquipment(roomId, equipment);
    }

    public void replaceEquipment(Long roomId, List<String> equipment) {
        jdbcTemplate.update("DELETE FROM room_equipment WHERE room_id = ?", roomId);
        if (equipment == null) {
            return;
        }
        for (String item : equipment) {
            jdbcTemplate.update(
                    "INSERT INTO room_equipment (room_id, equipment) VALUES (?, ?)",
                    roomId,
                    item
            );
        }
    }

    public void deleteById(Long roomId) {
        jdbcTemplate.update("DELETE FROM rooms WHERE id = ?", roomId);
    }

    private void attachEquipment(List<Room> rooms) {
        if (rooms.isEmpty()) {
            return;
        }

        String placeholders = rooms.stream().map(room -> "?").collect(Collectors.joining(", "));
        Object[] roomIds = rooms.stream().map(Room::getId).toArray();
        Map<Long, List<String>> equipmentByRoom = new HashMap<>();
        jdbcTemplate.query(
                "SELECT room_id, equipment FROM room_equipment "
                        + "WHERE room_id IN (" + placeholders + ") ORDER BY equipment",
                (RowCallbackHandler) resultSet -> equipmentByRoom
                        .computeIfAbsent(resultSet.getLong("room_id"), id -> new ArrayList<>())
                        .add(resultSet.getString("equipment")),
                roomIds
        );

        for (Room room : rooms) {
            room.setEquipment(equipmentByRoom.getOrDefault(room.getId(), List.of()));
        }
    }
}
